"""Domain enums, constants, and school operating-hour rules for Scheduling & Fleet."""

from datetime import time
from enum import Enum

# School operating hours (local school time)
SCHOOL_OPEN_TIME = time(6, 0)
SCHOOL_CLOSE_TIME = time(20, 0)

# Cancellation policy threshold (hours before lesson start)
CANCELLATION_PENALTY_HOURS = 3

# Default lesson durations in minutes
MIN_LESSON_DURATION_MINUTES = 30
MAX_LESSON_DURATION_MINUTES = 180
DEFAULT_SLOT_STEP_MINUTES = 30


class DayPatternPreset(str, Enum):
    WEEKDAYS = "weekdays"
    WEEKENDS = "weekends"
    EVERY_DAY = "every_day"
    CUSTOM = "custom"


class TimeRangePreset(str, Enum):
    EARLY_MORNING = "early_morning"  # 06:00 - 09:00
    MORNING = "morning"              # 09:00 - 12:00
    AFTERNOON = "afternoon"          # 12:00 - 16:00
    EVENING = "evening"              # 16:00 - 20:00
    CUSTOM = "custom"


TIME_RANGE_PRESETS: dict[str, tuple[time, time]] = {
    TimeRangePreset.EARLY_MORNING.value: (time(6, 0), time(9, 0)),
    TimeRangePreset.MORNING.value: (time(9, 0), time(12, 0)),
    TimeRangePreset.AFTERNOON.value: (time(12, 0), time(16, 0)),
    TimeRangePreset.EVENING.value: (time(16, 0), time(20, 0)),
}


class OverrideType(str, Enum):
    UNAVAILABLE = "unavailable"
    AVAILABLE = "available"


class FleetVehicleCategory(str, Enum):
    CAR = "car"
    SCOOTER = "scooter"
    TWO_WHEELER = "two_wheeler"
    SIMULATOR = "simulator"


class FuelType(str, Enum):
    PETROL = "petrol"
    DIESEL = "diesel"
    CNG = "cng"
    ELECTRIC = "electric"
    HYBRID = "hybrid"
    NONE = "none"


class TransmissionType(str, Enum):
    MANUAL = "manual"
    AUTOMATIC = "automatic"
    CVT = "cvt"
    NONE = "none"


class VehicleStatus(str, Enum):
    AVAILABLE = "available"
    BOOKED = "booked"
    IN_USE = "in_use"
    UNDER_MAINTENANCE = "under_maintenance"
    BREAKDOWN = "breakdown"
    INACTIVE = "inactive"


class MaintenanceRecordType(str, Enum):
    SCHEDULED_SERVICE = "scheduled_service"
    REPAIR = "repair"
    INSPECTION = "inspection"
    OTHER = "other"


class MaintenanceStatus(str, Enum):
    SCHEDULED = "scheduled"
    IN_PROGRESS = "in_progress"
    COMPLETED = "completed"
    CANCELLED = "cancelled"


class BreakdownSeverity(str, Enum):
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"
    CRITICAL = "critical"


class BreakdownStatus(str, Enum):
    OPEN = "open"
    REASSIGNMENT_PENDING = "reassignment_pending"
    RESOLVED = "resolved"


class InstructorEmploymentStatus(str, Enum):
    ACTIVE = "active"
    ON_LEAVE = "on_leave"
    PROBATION = "probation"
    INACTIVE = "inactive"


class LeaveType(str, Enum):
    LEAVE = "leave"
    TEMPORARY_UNAVAILABLE = "temporary_unavailable"
    SICK = "sick"
    EMERGENCY = "emergency"


class LeaveStatus(str, Enum):
    PENDING = "pending"
    APPROVED = "approved"
    REJECTED = "rejected"


class LessonType(str, Enum):
    CAR = "car"
    SCOOTER = "scooter"
    THEORY = "theory"
    SIMULATOR = "simulator"
    REFRESHER = "refresher"


class LessonStatus(str, Enum):
    CONFIRMED = "confirmed"
    PENDING_APPROVAL = "pending_approval"
    COMPLETED = "completed"
    CANCELLED = "cancelled"
    RESCHEDULED = "rescheduled"
    NO_SHOW = "no_show"


class BookingSource(str, Enum):
    LEARNER_SELF = "learner_self"
    STAFF_ASSISTED = "staff_assisted"
    ADMIN_ASSISTED = "admin_assisted"
    AUTO_SUGGESTED = "auto_suggested"


class CreditPolicyOutcome(str, Enum):
    NONE = "none"
    RESTORED = "restored"
    CONSUMED = "consumed"
    SCHOOL_WAIVED = "school_waived"
    DEBITED = "debited"


class ChangeRequestType(str, Enum):
    RESCHEDULE = "reschedule"
    CANCEL = "cancel"


class ChangeRequestStatus(str, Enum):
    PENDING = "pending"
    APPROVED = "approved"
    REJECTED = "rejected"


class ProposalStatus(str, Enum):
    PENDING = "pending"
    APPROVED = "approved"
    REJECTED = "rejected"


# Map lesson type -> required vehicle category (None means no road vehicle required)
LESSON_TYPE_REQUIRED_CATEGORY: dict[LessonType, FleetVehicleCategory | None] = {
    LessonType.CAR: FleetVehicleCategory.CAR,
    LessonType.SCOOTER: FleetVehicleCategory.SCOOTER,
    LessonType.THEORY: None,
    LessonType.SIMULATOR: FleetVehicleCategory.SIMULATOR,
    LessonType.REFRESHER: FleetVehicleCategory.CAR,
}

# Qualified category matching helper: "two_wheeler" qualifies for "scooter" and vice versa.
def category_matches(qualified: list[str], required: str) -> bool:
    q = {c.lower() for c in qualified}
    r = required.lower()
    if r in q:
        return True
    if r == FleetVehicleCategory.SCOOTER.value and FleetVehicleCategory.TWO_WHEELER.value in q:
        return True
    if r == FleetVehicleCategory.TWO_WHEELER.value and FleetVehicleCategory.SCOOTER.value in q:
        return True
    return False
