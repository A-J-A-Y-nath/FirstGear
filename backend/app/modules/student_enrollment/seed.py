"""Idempotent seed script for initial FirstGear courses and document types.

Usage:
    cd backend
    python -m app.modules.student_enrollment.seed
"""

from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.session import SessionLocal
from app.modules.student_enrollment.constants import DEFAULT_ALLOWED_MIME_TYPES, VehicleCategory
from app.modules.student_enrollment.models import Course, DocumentTypeConfig

INITIAL_COURSES = [
    {
        "code": "two_wheeler",
        "name": "Two-Wheeler",
        "description": "Scooter riding course for beginners with road-signs foundation class.",
        "vehicle_category": VehicleCategory.TWO_WHEELER,
        "price_inr": Decimal("3500.00"),
        "extra_lesson_price_inr": Decimal("300.00"),
        "is_per_lesson": False,
        "lesson_count": 10,
        "lesson_duration_minutes": 30,
        "included_services": [
            "10 scooter riding lessons (30 min each)",
            "Road-signs foundation class",
        ],
        "includes_home_pickup": False,
        "includes_theory": True,
        "simulator_sessions": 0,
        "includes_licence_assistance": False,
        "includes_rto_test_booking": False,
        "includes_test_day_vehicle": False,
        "is_active": True,
        "display_order": 1,
    },
    {
        "code": "car_learner",
        "name": "Car Learner",
        "description": "Comprehensive dual-control car training with pickup, theory, and simulator practice.",
        "vehicle_category": VehicleCategory.CAR,
        "price_inr": Decimal("7500.00"),
        "extra_lesson_price_inr": Decimal("450.00"),
        "is_per_lesson": False,
        "lesson_count": 20,
        "lesson_duration_minutes": 45,
        "included_services": [
            "20 dual-control car lessons (45 min each)",
            "Home pickup",
            "Theory classes",
            "4 simulator sessions",
        ],
        "includes_home_pickup": True,
        "includes_theory": True,
        "simulator_sessions": 4,
        "includes_licence_assistance": False,
        "includes_rto_test_booking": False,
        "includes_test_day_vehicle": False,
        "is_active": True,
        "display_order": 2,
    },
    {
        "code": "car_licence",
        "name": "Car + Licence",
        "description": "Complete Car Learner package plus RTO licence assistance, test booking, and test-day vehicle.",
        "vehicle_category": VehicleCategory.CAR,
        "price_inr": Decimal("10500.00"),
        "extra_lesson_price_inr": Decimal("450.00"),
        "is_per_lesson": False,
        "lesson_count": 20,
        "lesson_duration_minutes": 45,
        "included_services": [
            "20 dual-control car lessons (45 min each)",
            "Home pickup",
            "Theory classes",
            "4 simulator sessions",
            "Licence paperwork assistance",
            "RTO test booking assistance",
            "School vehicle on test day",
        ],
        "includes_home_pickup": True,
        "includes_theory": True,
        "simulator_sessions": 4,
        "includes_licence_assistance": True,
        "includes_rto_test_booking": True,
        "includes_test_day_vehicle": True,
        "is_active": True,
        "display_order": 3,
    },
    {
        "code": "refresher",
        "name": "Refresher",
        "description": "One-hour confidence-building session for existing licence holders.",
        "vehicle_category": VehicleCategory.CAR,
        "price_inr": Decimal("700.00"),
        "extra_lesson_price_inr": Decimal("700.00"),
        "is_per_lesson": True,
        "lesson_count": 1,
        "lesson_duration_minutes": 60,
        "included_services": [
            "1-hour practical refresher lesson for licence holders",
        ],
        "includes_home_pickup": False,
        "includes_theory": False,
        "simulator_sessions": 0,
        "includes_licence_assistance": False,
        "includes_rto_test_booking": False,
        "includes_test_day_vehicle": False,
        "is_active": True,
        "display_order": 4,
    },
]

INITIAL_DOCUMENT_TYPES = [
    {
        "code": "identity_proof",
        "label": "Identity Proof",
        "description": "Aadhaar, PAN, Passport, or Voter ID copy.",
        "is_required": True,
        "is_active": True,
        "allowed_mime_types": DEFAULT_ALLOWED_MIME_TYPES,
        "max_size_mb": 10,
        "display_order": 1,
    },
    {
        "code": "address_proof",
        "label": "Address Proof",
        "description": "Utility bill, Aadhaar, rental agreement, or passport showing current address.",
        "is_required": True,
        "is_active": True,
        "allowed_mime_types": DEFAULT_ALLOWED_MIME_TYPES,
        "max_size_mb": 10,
        "display_order": 2,
    },
    {
        "code": "photograph",
        "label": "Passport Photograph",
        "description": "Recent color passport-size photograph.",
        "is_required": True,
        "is_active": True,
        "allowed_mime_types": ["image/jpeg", "image/png", "image/webp"],
        "max_size_mb": 5,
        "display_order": 3,
    },
    {
        "code": "learners_licence",
        "label": "Learner's Licence",
        "description": "Valid RTO Learner's Licence (LL), if already issued.",
        "is_required": False,
        "is_active": True,
        "allowed_mime_types": DEFAULT_ALLOWED_MIME_TYPES,
        "max_size_mb": 10,
        "display_order": 4,
    },
    {
        "code": "enrollment_form",
        "label": "Signed Enrollment Form",
        "description": "Completed and signed FirstGear enrollment agreement.",
        "is_required": False,
        "is_active": True,
        "allowed_mime_types": DEFAULT_ALLOWED_MIME_TYPES,
        "max_size_mb": 10,
        "display_order": 5,
    },
    {
        "code": "other",
        "label": "Other Supporting Document",
        "description": "Medical certificate or any additional RTO supporting record.",
        "is_required": False,
        "is_active": True,
        "allowed_mime_types": DEFAULT_ALLOWED_MIME_TYPES,
        "max_size_mb": 10,
        "display_order": 6,
    },
]


def seed_defaults(db: Session) -> tuple[int, int]:
    """Insert missing initial courses and document types. Returns (courses_added, doc_types_added)."""
    courses_added = 0
    for data in INITIAL_COURSES:
        exists = db.execute(select(Course.id).where(Course.code == data["code"])).scalar_one_or_none()
        if exists is None:
            db.add(Course(**data))
            courses_added += 1

    doc_types_added = 0
    for data in INITIAL_DOCUMENT_TYPES:
        exists = db.execute(
            select(DocumentTypeConfig.id).where(DocumentTypeConfig.code == data["code"])
        ).scalar_one_or_none()
        if exists is None:
            db.add(DocumentTypeConfig(**data))
            doc_types_added += 1

    db.commit()
    return courses_added, doc_types_added


def main() -> int:
    db = SessionLocal()
    try:
        courses_added, doc_types_added = seed_defaults(db)
        print(
            f"Seed complete: added {courses_added} course(s) and {doc_types_added} document type(s)."
        )
        return 0
    finally:
        db.close()


if __name__ == "__main__":
    raise SystemExit(main())
