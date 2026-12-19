"""Domain enums and constants for the Student & Enrollment Management module."""

from enum import Enum


class EnquirySource(str, Enum):
    CALL = "call"
    WHATSAPP = "whatsapp"
    WALK_IN = "walk_in"
    OTHER = "other"


class FollowUpChannel(str, Enum):
    CALL = "call"
    WHATSAPP = "whatsapp"
    WALK_IN = "walk_in"
    EMAIL = "email"
    OTHER = "other"


class EnquiryStatus(str, Enum):
    NEW = "new"
    CONTACTED = "contacted"
    TRIAL_SCHEDULED = "trial_scheduled"
    TRIAL_COMPLETED = "trial_completed"
    CONVERTED = "converted"
    LOST = "lost"


class VehicleCategory(str, Enum):
    TWO_WHEELER = "two_wheeler"
    CAR = "car"
    BOTH = "both"


class TrialVehicleCategory(str, Enum):
    TWO_WHEELER = "two_wheeler"
    CAR = "car"


class LicenceStatus(str, Enum):
    NONE = "none"
    APPLIED = "applied"
    VALID = "valid"
    EXPIRED = "expired"


class DrivingExperience(str, Enum):
    NONE = "none"
    BEGINNER = "beginner"
    INTERMEDIATE = "intermediate"
    LICENSED = "licensed"


class TrialOutcome(str, Enum):
    SCHEDULED = "scheduled"
    COMPLETED_INTERESTED = "completed_interested"
    COMPLETED_NOT_INTERESTED = "completed_not_interested"
    NO_SHOW = "no_show"
    RESCHEDULED = "rescheduled"
    CANCELLED = "cancelled"


class EnrollmentStatus(str, Enum):
    ACTIVE = "active"
    COMPLETED = "completed"
    ON_HOLD = "on_hold"
    CANCELLED = "cancelled"


class InitialPaymentMethod(str, Enum):
    CASH = "cash"
    CARD = "card"
    UPI = "upi"
    BANK_TRANSFER = "bank_transfer"
    PENDING = "pending"


class FinanceSyncStatus(str, Enum):
    PENDING_INTEGRATION = "pending_integration"
    SYNCED = "synced"
    MANUAL = "manual"


class DocumentStatus(str, Enum):
    PENDING = "pending"
    UPLOADED = "uploaded"
    VERIFIED = "verified"
    REJECTED = "rejected"


DEFAULT_ALLOWED_MIME_TYPES = [
    "application/pdf",
    "image/jpeg",
    "image/png",
    "image/webp",
]
