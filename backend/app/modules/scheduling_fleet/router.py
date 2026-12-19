"""FastAPI routers for Scheduling, Availability, Instructor, and Vehicle Management (/api/v1/scheduling)."""

from datetime import date
from typing import List, Optional
from uuid import UUID

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, require_roles
from app.core.exceptions import AppError
from app.core.roles import UserRole
from app.db.session import get_db
from app.models.user import User
from app.modules.scheduling_fleet import scheduling_engine, services
from app.modules.scheduling_fleet.constants import (
    ChangeRequestStatus,
    LessonStatus,
    LessonType,
    VehicleStatus,
)
from app.modules.scheduling_fleet.models import InstructorProfile
from app.modules.scheduling_fleet.schemas import (
    AvailabilityOverrideCreate,
    BookingChangeRequestCreate,
    BookingChangeRequestRead,
    BookingChangeRequestReview,
    BookingHistoryRead,
    BreakdownProposalRead,
    BreakdownReportCreate,
    BreakdownReportRead,
    BreakdownResolveRequest,
    ConstraintValidationResult,
    FuelLogCreate,
    FuelLogRead,
    InstructorCreate,
    InstructorLeaveCreate,
    InstructorLeaveRead,
    InstructorRead,
    InstructorShiftInput,
    InstructorUpdate,
    LearnerAvailabilityBundleRead,
    LearnerAvailabilityUpdate,
    LessonBookingCancelRequest,
    LessonBookingCreate,
    LessonBookingRead,
    LessonBookingRescheduleRequest,
    MaintenanceCreate,
    MaintenanceRead,
    SchedulingSuggestionCandidate,
    SchedulingSuggestionRequest,
    VehicleCreate,
    VehicleRead,
    VehicleReminderRead,
    VehicleUpdate,
)
from app.modules.student_enrollment.models import Learner
from app.schemas.common import ApiResponse

router = APIRouter(prefix="/scheduling", tags=["Scheduling & Fleet"])


def _resolve_learner_for_self(db: Session, user: User) -> Learner:
    learner = db.execute(select(Learner).where(Learner.user_id == user.id)).scalar_one_or_none()
    if learner is None:
        raise AppError(
            "LEARNER_PROFILE_NOT_LINKED",
            "No learner profile is linked to this account yet.",
            status.HTTP_404_NOT_FOUND,
        )
    return learner


def _ensure_learner_access(db: Session, user: User, learner_id: UUID) -> None:
    if user.role in (UserRole.ADMIN_OWNER, UserRole.OFFICE_STAFF):
        return
    if user.role == UserRole.LEARNER_PARENT:
        learner = _resolve_learner_for_self(db, user)
        if learner.id == learner_id:
            return
    raise AppError("FORBIDDEN", "You do not have permission to access this learner's schedule.", status.HTTP_403_FORBIDDEN)


# ---------------------------------------------------------------------------
# 1. Learner Availability & Preferences
# ---------------------------------------------------------------------------
@router.get("/learners/me/availability", response_model=ApiResponse[LearnerAvailabilityBundleRead])
def get_my_availability(
    current_user: User = Depends(require_roles(UserRole.LEARNER_PARENT)),
    db: Session = Depends(get_db),
) -> ApiResponse[LearnerAvailabilityBundleRead]:
    learner = _resolve_learner_for_self(db, current_user)
    return ApiResponse(data=services.get_learner_availability_bundle(db, learner.id))


@router.put("/learners/me/availability", response_model=ApiResponse[LearnerAvailabilityBundleRead])
def update_my_availability(
    payload: LearnerAvailabilityUpdate,
    current_user: User = Depends(require_roles(UserRole.LEARNER_PARENT)),
    db: Session = Depends(get_db),
) -> ApiResponse[LearnerAvailabilityBundleRead]:
    learner = _resolve_learner_for_self(db, current_user)
    bundle = services.update_learner_availability(db, learner.id, payload)
    msg = (
        "Availability updated. Note: conflicting confirmed bookings were NOT modified automatically."
        if bundle.conflicting_bookings
        else "Availability and preferences updated."
    )
    return ApiResponse(data=bundle, message=msg)


@router.get("/learners/{learner_id}/availability", response_model=ApiResponse[LearnerAvailabilityBundleRead])
def get_learner_availability(
    learner_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[LearnerAvailabilityBundleRead]:
    _ensure_learner_access(db, current_user, learner_id)
    return ApiResponse(data=services.get_learner_availability_bundle(db, learner_id))


@router.put("/learners/{learner_id}/availability", response_model=ApiResponse[LearnerAvailabilityBundleRead])
def update_learner_availability(
    learner_id: UUID,
    payload: LearnerAvailabilityUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[LearnerAvailabilityBundleRead]:
    _ensure_learner_access(db, current_user, learner_id)
    bundle = services.update_learner_availability(db, learner_id, payload)
    msg = (
        "Availability updated. Conflicting confirmed bookings were preserved."
        if bundle.conflicting_bookings
        else "Availability updated."
    )
    return ApiResponse(data=bundle, message=msg)


@router.post(
    "/learners/{learner_id}/availability/overrides",
    response_model=ApiResponse[LearnerAvailabilityBundleRead],
    status_code=status.HTTP_201_CREATED,
)
def add_availability_override(
    learner_id: UUID,
    payload: AvailabilityOverrideCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[LearnerAvailabilityBundleRead]:
    _ensure_learner_access(db, current_user, learner_id)
    bundle = services.create_availability_override(db, learner_id, payload)
    msg = (
        "Override saved. Existing confirmed bookings were NOT changed; review conflicts below."
        if bundle.conflicting_bookings
        else "Availability override saved."
    )
    return ApiResponse(data=bundle, message=msg)


@router.delete(
    "/learners/{learner_id}/availability/overrides/{override_id}",
    response_model=ApiResponse[dict],
)
def remove_availability_override(
    learner_id: UUID,
    override_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[dict]:
    _ensure_learner_access(db, current_user, learner_id)
    services.delete_availability_override(db, learner_id, override_id)
    return ApiResponse(data={"deleted": True}, message="Availability override removed.")


# ---------------------------------------------------------------------------
# 2. Instructor Management, Shifts & Leave
# ---------------------------------------------------------------------------
@router.get("/instructors", response_model=ApiResponse[List[InstructorRead]])
def list_instructors(
    category: Optional[str] = Query(default=None),
    include_inactive: bool = Query(default=False),
    _current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[List[InstructorRead]]:
    rows = services.list_instructors(db, category=category, include_inactive=include_inactive)
    return ApiResponse(data=[InstructorRead.model_validate(r) for r in rows])


@router.post("/instructors", response_model=ApiResponse[InstructorRead], status_code=status.HTTP_201_CREATED)
def create_instructor(
    payload: InstructorCreate,
    _current_user: User = Depends(require_roles(UserRole.ADMIN_OWNER, UserRole.OFFICE_STAFF)),
    db: Session = Depends(get_db),
) -> ApiResponse[InstructorRead]:
    inst = services.create_instructor(db, payload)
    return ApiResponse(data=InstructorRead.model_validate(inst), message="Instructor profile created.")


@router.get("/instructors/{instructor_id}", response_model=ApiResponse[InstructorRead])
def get_instructor(
    instructor_id: UUID,
    _current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[InstructorRead]:
    return ApiResponse(data=InstructorRead.model_validate(services.get_instructor_or_404(db, instructor_id)))


@router.patch("/instructors/{instructor_id}", response_model=ApiResponse[InstructorRead])
def update_instructor(
    instructor_id: UUID,
    payload: InstructorUpdate,
    _current_user: User = Depends(require_roles(UserRole.ADMIN_OWNER, UserRole.OFFICE_STAFF)),
    db: Session = Depends(get_db),
) -> ApiResponse[InstructorRead]:
    inst = services.update_instructor(db, instructor_id, payload)
    return ApiResponse(data=InstructorRead.model_validate(inst), message="Instructor profile updated.")


@router.put("/instructors/{instructor_id}/shifts", response_model=ApiResponse[InstructorRead])
def replace_instructor_shifts(
    instructor_id: UUID,
    shifts: List[InstructorShiftInput],
    _current_user: User = Depends(require_roles(UserRole.ADMIN_OWNER, UserRole.OFFICE_STAFF)),
    db: Session = Depends(get_db),
) -> ApiResponse[InstructorRead]:
    inst = services.replace_instructor_shifts(db, instructor_id, shifts)
    return ApiResponse(data=InstructorRead.model_validate(inst), message="Instructor shifts updated.")


@router.post(
    "/instructors/{instructor_id}/leaves",
    response_model=ApiResponse[InstructorLeaveRead],
    status_code=status.HTTP_201_CREATED,
)
def add_instructor_leave(
    instructor_id: UUID,
    payload: InstructorLeaveCreate,
    current_user: User = Depends(require_roles(UserRole.ADMIN_OWNER, UserRole.OFFICE_STAFF, UserRole.INSTRUCTOR)),
    db: Session = Depends(get_db),
) -> ApiResponse[InstructorLeaveRead]:
    leave = services.create_instructor_leave(db, instructor_id, payload, actor=current_user)
    return ApiResponse(data=InstructorLeaveRead.model_validate(leave), message="Leave / unavailability recorded.")


@router.delete("/instructors/{instructor_id}/leaves/{leave_id}", response_model=ApiResponse[dict])
def delete_instructor_leave(
    instructor_id: UUID,
    leave_id: UUID,
    _current_user: User = Depends(require_roles(UserRole.ADMIN_OWNER, UserRole.OFFICE_STAFF)),
    db: Session = Depends(get_db),
) -> ApiResponse[dict]:
    services.delete_instructor_leave(db, instructor_id, leave_id)
    return ApiResponse(data={"deleted": True}, message="Leave record deleted.")


# ---------------------------------------------------------------------------
# 3. Vehicle Management, Maintenance, Fuel & Breakdowns
# ---------------------------------------------------------------------------
@router.get("/vehicles/reminders", response_model=ApiResponse[List[VehicleReminderRead]])
def list_vehicle_reminders(
    days_ahead: int = Query(default=30, ge=1, le=365),
    _current_user: User = Depends(require_roles(UserRole.ADMIN_OWNER, UserRole.OFFICE_STAFF, UserRole.INSTRUCTOR)),
    db: Session = Depends(get_db),
) -> ApiResponse[List[VehicleReminderRead]]:
    return ApiResponse(data=services.get_vehicle_expiry_reminders(db, days_ahead=days_ahead))


@router.get("/vehicles", response_model=ApiResponse[List[VehicleRead]])
def list_vehicles(
    category: Optional[str] = Query(default=None),
    vehicle_status: Optional[VehicleStatus] = Query(default=None, alias="status"),
    include_inactive: bool = Query(default=False),
    _current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[List[VehicleRead]]:
    rows = services.list_vehicles(
        db, category=category, vehicle_status=vehicle_status, include_inactive=include_inactive
    )
    return ApiResponse(data=[VehicleRead.model_validate(v) for v in rows])


@router.post("/vehicles", response_model=ApiResponse[VehicleRead], status_code=status.HTTP_201_CREATED)
def create_vehicle(
    payload: VehicleCreate,
    _current_user: User = Depends(require_roles(UserRole.ADMIN_OWNER, UserRole.OFFICE_STAFF)),
    db: Session = Depends(get_db),
) -> ApiResponse[VehicleRead]:
    veh = services.create_vehicle(db, payload)
    return ApiResponse(data=VehicleRead.model_validate(veh), message="Vehicle added to fleet.")


@router.get("/vehicles/{vehicle_id}", response_model=ApiResponse[VehicleRead])
def get_vehicle(
    vehicle_id: UUID,
    _current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[VehicleRead]:
    return ApiResponse(data=VehicleRead.model_validate(services.get_vehicle_or_404(db, vehicle_id)))


@router.patch("/vehicles/{vehicle_id}", response_model=ApiResponse[VehicleRead])
def update_vehicle(
    vehicle_id: UUID,
    payload: VehicleUpdate,
    _current_user: User = Depends(require_roles(UserRole.ADMIN_OWNER, UserRole.OFFICE_STAFF)),
    db: Session = Depends(get_db),
) -> ApiResponse[VehicleRead]:
    veh = services.update_vehicle(db, vehicle_id, payload)
    return ApiResponse(data=VehicleRead.model_validate(veh), message="Vehicle updated.")


@router.get("/vehicles/{vehicle_id}/maintenance", response_model=ApiResponse[List[MaintenanceRead]])
def list_maintenance(
    vehicle_id: UUID,
    _current_user: User = Depends(require_roles(UserRole.ADMIN_OWNER, UserRole.OFFICE_STAFF, UserRole.INSTRUCTOR)),
    db: Session = Depends(get_db),
) -> ApiResponse[List[MaintenanceRead]]:
    rows = services.list_maintenance_records(db, vehicle_id)
    return ApiResponse(data=[MaintenanceRead.model_validate(r) for r in rows])


@router.post(
    "/vehicles/{vehicle_id}/maintenance",
    response_model=ApiResponse[MaintenanceRead],
    status_code=status.HTTP_201_CREATED,
)
def add_maintenance(
    vehicle_id: UUID,
    payload: MaintenanceCreate,
    current_user: User = Depends(require_roles(UserRole.ADMIN_OWNER, UserRole.OFFICE_STAFF)),
    db: Session = Depends(get_db),
) -> ApiResponse[MaintenanceRead]:
    rec = services.add_maintenance_record(db, vehicle_id, payload, actor=current_user)
    return ApiResponse(data=MaintenanceRead.model_validate(rec), message="Maintenance record saved.")


@router.get("/vehicles/{vehicle_id}/fuel-logs", response_model=ApiResponse[List[FuelLogRead]])
def list_fuel_logs(
    vehicle_id: UUID,
    _current_user: User = Depends(require_roles(UserRole.ADMIN_OWNER, UserRole.OFFICE_STAFF, UserRole.INSTRUCTOR)),
    db: Session = Depends(get_db),
) -> ApiResponse[List[FuelLogRead]]:
    rows = services.list_fuel_logs(db, vehicle_id)
    return ApiResponse(data=[FuelLogRead.model_validate(r) for r in rows])


@router.post(
    "/vehicles/{vehicle_id}/fuel-logs",
    response_model=ApiResponse[FuelLogRead],
    status_code=status.HTTP_201_CREATED,
)
def add_fuel_log(
    vehicle_id: UUID,
    payload: FuelLogCreate,
    current_user: User = Depends(require_roles(UserRole.ADMIN_OWNER, UserRole.OFFICE_STAFF, UserRole.INSTRUCTOR)),
    db: Session = Depends(get_db),
) -> ApiResponse[FuelLogRead]:
    log = services.add_fuel_log(db, vehicle_id, payload, actor=current_user)
    return ApiResponse(data=FuelLogRead.model_validate(log), message="Fuel expense logged.")


@router.get("/breakdowns", response_model=ApiResponse[List[BreakdownReportRead]])
def list_breakdowns(
    vehicle_id: Optional[UUID] = Query(default=None),
    _current_user: User = Depends(require_roles(UserRole.ADMIN_OWNER, UserRole.OFFICE_STAFF, UserRole.INSTRUCTOR)),
    db: Session = Depends(get_db),
) -> ApiResponse[List[BreakdownReportRead]]:
    return ApiResponse(data=services.list_breakdowns(db, vehicle_id=vehicle_id))


@router.post(
    "/vehicles/{vehicle_id}/breakdowns",
    response_model=ApiResponse[BreakdownReportRead],
    status_code=status.HTTP_201_CREATED,
)
def report_breakdown(
    vehicle_id: UUID,
    payload: BreakdownReportCreate,
    current_user: User = Depends(require_roles(UserRole.ADMIN_OWNER, UserRole.OFFICE_STAFF, UserRole.INSTRUCTOR)),
    db: Session = Depends(get_db),
) -> ApiResponse[BreakdownReportRead]:
    report = services.report_vehicle_breakdown(db, vehicle_id, payload, actor=current_user)
    return ApiResponse(
        data=report,
        message=(
            f"Breakdown recorded. {report.affected_bookings_count} future lesson(s) flagged for reassignment."
        ),
    )


@router.post(
    "/breakdowns/proposals/{proposal_id}/approve",
    response_model=ApiResponse[BreakdownProposalRead],
)
def approve_reassignment(
    proposal_id: UUID,
    replacement_vehicle_id: Optional[UUID] = Query(default=None),
    current_user: User = Depends(require_roles(UserRole.ADMIN_OWNER, UserRole.OFFICE_STAFF)),
    db: Session = Depends(get_db),
) -> ApiResponse[BreakdownProposalRead]:
    proposal = services.approve_breakdown_proposal(
        db, proposal_id, actor=current_user, replacement_vehicle_id=replacement_vehicle_id
    )
    return ApiResponse(data=proposal, message="Vehicle reassignment approved and notifications sent.")


@router.post(
    "/breakdowns/{report_id}/resolve",
    response_model=ApiResponse[BreakdownReportRead],
)
def resolve_breakdown(
    report_id: UUID,
    payload: BreakdownResolveRequest,
    _current_user: User = Depends(require_roles(UserRole.ADMIN_OWNER, UserRole.OFFICE_STAFF)),
    db: Session = Depends(get_db),
) -> ApiResponse[BreakdownReportRead]:
    report = services.resolve_breakdown_report(db, report_id, payload)
    return ApiResponse(data=report, message="Breakdown report resolved.")


# ---------------------------------------------------------------------------
# 4. Lesson Bookings, Validation, Cancellation, Rescheduling & Suggestions
# ---------------------------------------------------------------------------
@router.get("/bookings", response_model=ApiResponse[List[LessonBookingRead]])
def list_bookings(
    date_from: Optional[date] = Query(default=None),
    date_to: Optional[date] = Query(default=None),
    learner_id: Optional[UUID] = Query(default=None),
    instructor_id: Optional[UUID] = Query(default=None),
    vehicle_id: Optional[UUID] = Query(default=None),
    lesson_type: Optional[LessonType] = Query(default=None),
    booking_status: Optional[LessonStatus] = Query(default=None, alias="status"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[List[LessonBookingRead]]:
    # Enforce scoped visibility for learners and instructors
    scoped_learner = learner_id
    scoped_instructor = instructor_id
    if current_user.role == UserRole.LEARNER_PARENT:
        learner = _resolve_learner_for_self(db, current_user)
        scoped_learner = learner.id
    elif current_user.role == UserRole.INSTRUCTOR:
        inst = db.execute(
            select(InstructorProfile).where(InstructorProfile.user_id == current_user.id)
        ).scalar_one_or_none()
        if inst is not None:
            scoped_instructor = inst.id

    items = services.list_bookings(
        db,
        date_from=date_from,
        date_to=date_to,
        learner_id=scoped_learner,
        instructor_id=scoped_instructor,
        vehicle_id=vehicle_id,
        lesson_type=lesson_type,
        booking_status=booking_status,
    )
    return ApiResponse(data=items)


@router.post("/bookings/validate", response_model=ApiResponse[ConstraintValidationResult])
def validate_booking(
    payload: LessonBookingCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[ConstraintValidationResult]:
    _ensure_learner_access(db, current_user, payload.learner_id)
    inst = services.get_instructor_or_404(db, payload.instructor_id, load_children=False)
    veh = services.get_vehicle_or_404(db, payload.vehicle_id) if payload.vehicle_id else None
    violations, credits = scheduling_engine.validate_booking_constraints(
        db,
        learner_id=payload.learner_id,
        instructor=inst,
        vehicle=veh,
        lesson_type=payload.lesson_type,
        scheduled_date=payload.scheduled_date,
        start_t=payload.start_time,
        duration_minutes=payload.duration_minutes,
        pickup_required=payload.pickup_required,
        pickup_location=payload.pickup_location,
        enrollment_id=payload.enrollment_id,
        check_credits=True,
        check_learner_availability=not payload.skip_learner_availability_check,
    )
    return ApiResponse(
        data=ConstraintValidationResult(
            is_valid=len(violations) == 0,
            violations=violations,
            available_credits=credits,
        )
    )


@router.post("/bookings", response_model=ApiResponse[LessonBookingRead], status_code=status.HTTP_201_CREATED)
def create_booking(
    payload: LessonBookingCreate,
    current_user: User = Depends(
        require_roles(UserRole.ADMIN_OWNER, UserRole.OFFICE_STAFF, UserRole.LEARNER_PARENT)
    ),
    db: Session = Depends(get_db),
) -> ApiResponse[LessonBookingRead]:
    _ensure_learner_access(db, current_user, payload.learner_id)
    booking = services.create_booking(db, payload, actor=current_user)
    return ApiResponse(data=booking, message="Lesson booking confirmed.")


@router.get("/bookings/{booking_id}", response_model=ApiResponse[LessonBookingRead])
def get_booking(
    booking_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[LessonBookingRead]:
    booking = services.get_booking_or_404(db, booking_id)
    if current_user.role == UserRole.LEARNER_PARENT:
        _ensure_learner_access(db, current_user, booking.learner_id)
    return ApiResponse(data=services.serialize_booking(db, booking))


@router.post("/bookings/{booking_id}/cancel", response_model=ApiResponse[LessonBookingRead])
def cancel_booking(
    booking_id: UUID,
    payload: LessonBookingCancelRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[LessonBookingRead]:
    booking = services.get_booking_or_404(db, booking_id)
    if current_user.role == UserRole.LEARNER_PARENT:
        _ensure_learner_access(db, current_user, booking.learner_id)
    result = services.cancel_booking(db, booking_id, payload, actor=current_user)
    return ApiResponse(
        data=result,
        message=f"Lesson cancelled. Credit policy applied: {result.credit_policy_applied.value}.",
    )


@router.post("/bookings/{booking_id}/reschedule", response_model=ApiResponse[LessonBookingRead])
def reschedule_booking(
    booking_id: UUID,
    payload: LessonBookingRescheduleRequest,
    current_user: User = Depends(require_roles(UserRole.ADMIN_OWNER, UserRole.OFFICE_STAFF)),
    db: Session = Depends(get_db),
) -> ApiResponse[LessonBookingRead]:
    result = services.reschedule_booking(db, booking_id, payload, actor=current_user)
    return ApiResponse(data=result, message="Lesson rescheduled successfully.")


@router.get("/bookings/{booking_id}/history", response_model=ApiResponse[List[BookingHistoryRead]])
def get_booking_history(
    booking_id: UUID,
    _current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[List[BookingHistoryRead]]:
    rows = services.get_booking_history(db, booking_id)
    return ApiResponse(data=[BookingHistoryRead.model_validate(r) for r in rows])


@router.post(
    "/suggestions",
    response_model=ApiResponse[List[SchedulingSuggestionCandidate]],
)
def suggest_slots(
    payload: SchedulingSuggestionRequest,
    current_user: User = Depends(
        require_roles(UserRole.ADMIN_OWNER, UserRole.OFFICE_STAFF, UserRole.LEARNER_PARENT)
    ),
    db: Session = Depends(get_db),
) -> ApiResponse[List[SchedulingSuggestionCandidate]]:
    _ensure_learner_access(db, current_user, payload.learner_id)
    candidates = scheduling_engine.generate_scheduling_suggestions(
        db,
        learner_id=payload.learner_id,
        lesson_type=payload.lesson_type,
        start_date=payload.start_date,
        end_date=payload.end_date,
        duration_minutes=payload.duration_minutes,
        max_suggestions=payload.max_suggestions,
        pickup_required_override=payload.pickup_required,
    )
    return ApiResponse(
        data=candidates,
        message=f"Generated {len(candidates)} ranked slot suggestion(s) for review.",
    )


# ---------------------------------------------------------------------------
# 5. Booking Change Requests (conflict resolution / reschedule requests)
# ---------------------------------------------------------------------------
@router.get("/change-requests", response_model=ApiResponse[List[BookingChangeRequestRead]])
def list_change_requests(
    status_filter: Optional[ChangeRequestStatus] = Query(default=None, alias="status"),
    booking_id: Optional[UUID] = Query(default=None),
    _current_user: User = Depends(require_roles(UserRole.ADMIN_OWNER, UserRole.OFFICE_STAFF)),
    db: Session = Depends(get_db),
) -> ApiResponse[List[BookingChangeRequestRead]]:
    rows = services.list_change_requests(db, status_filter=status_filter, booking_id=booking_id)
    return ApiResponse(data=[BookingChangeRequestRead.model_validate(r) for r in rows])


@router.post(
    "/change-requests",
    response_model=ApiResponse[BookingChangeRequestRead],
    status_code=status.HTTP_201_CREATED,
)
def create_change_request(
    payload: BookingChangeRequestCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[BookingChangeRequestRead]:
    booking = services.get_booking_or_404(db, payload.booking_id)
    if current_user.role == UserRole.LEARNER_PARENT:
        _ensure_learner_access(db, current_user, booking.learner_id)
    req = services.create_change_request(db, payload, actor=current_user)
    return ApiResponse(
        data=BookingChangeRequestRead.model_validate(req),
        message="Change request submitted for staff review.",
    )


@router.patch("/change-requests/{request_id}", response_model=ApiResponse[BookingChangeRequestRead])
def review_change_request(
    request_id: UUID,
    payload: BookingChangeRequestReview,
    current_user: User = Depends(require_roles(UserRole.ADMIN_OWNER, UserRole.OFFICE_STAFF)),
    db: Session = Depends(get_db),
) -> ApiResponse[BookingChangeRequestRead]:
    req = services.review_change_request(db, request_id, payload, actor=current_user)
    return ApiResponse(
        data=BookingChangeRequestRead.model_validate(req),
        message="Change request updated.",
    )
