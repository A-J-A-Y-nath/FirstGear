"""Integration contracts for external shared services (Lesson Credits & Notifications).

DESIGN RULE:
Do NOT create an independent lesson credit ledger inside `scheduling_fleet`.
All credit checks, debits, and restorations flow through `LessonCreditServiceContract`.
All learner/instructor alerts flow through `NotificationServiceContract`.
"""

from dataclasses import dataclass, field
from datetime import datetime
import logging
from typing import Any, Optional, Protocol
from uuid import UUID, uuid4

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.modules.scheduling_fleet.constants import LessonStatus
from app.modules.student_enrollment.models import Enrollment

logger = logging.getLogger("firstgear.scheduling_fleet.integrations")


@dataclass
class CreditAvailability:
    has_credits: bool
    available_credits: int
    total_allocated: int
    consumed_or_reserved: int
    enrollment_id: Optional[UUID] = None
    source: str = "enrollment_allocation_adapter"


@dataclass
class CreditTransactionResult:
    reference: str
    delta: int
    reason: str
    applied: bool = True
    metadata: dict[str, Any] = field(default_factory=dict)


class LessonCreditServiceContract(Protocol):
    def check_availability(
        self,
        db: Session,
        learner_id: UUID,
        enrollment_id: Optional[UUID] = None,
    ) -> CreditAvailability: ...

    def reserve_credit(
        self,
        db: Session,
        learner_id: UUID,
        booking_id: UUID,
        enrollment_id: Optional[UUID] = None,
    ) -> CreditTransactionResult: ...

    def restore_credit(
        self,
        db: Session,
        learner_id: UUID,
        booking_id: UUID,
        reason: str,
        waived_by_school: bool = False,
    ) -> CreditTransactionResult: ...

    def consume_credit(
        self,
        db: Session,
        learner_id: UUID,
        booking_id: UUID,
        reason: str,
    ) -> CreditTransactionResult: ...


class SharedEnrollmentCreditAdapter:
    """Read-through adapter against the shared `enrollments.allocated_lesson_credits`.

    Avoids duplicating a separate credit ledger table. When the dedicated Finance /
    Credits module exposes its shared service, swap this adapter in one place.
    """

    def check_availability(
        self,
        db: Session,
        learner_id: UUID,
        enrollment_id: Optional[UUID] = None,
    ) -> CreditAvailability:
        from app.modules.scheduling_fleet.models import LessonBooking

        enroll_stmt = select(Enrollment).where(Enrollment.learner_id == learner_id)
        if enrollment_id is not None:
            enroll_stmt = enroll_stmt.where(Enrollment.id == enrollment_id)
        enrollments = list(db.execute(enroll_stmt).scalars().all())
        total_allocated = sum(int(e.allocated_lesson_credits or 0) for e in enrollments)
        selected_enrollment_id = enrollment_id or (enrollments[0].id if enrollments else None)

        used_stmt = select(func.count(LessonBooking.id)).where(
            LessonBooking.learner_id == learner_id,
            LessonBooking.status.in_(
                [
                    LessonStatus.CONFIRMED,
                    LessonStatus.COMPLETED,
                    LessonStatus.NO_SHOW,
                ]
            ),
        )
        # Also count late cancellations where credit was consumed
        late_cancel_stmt = select(func.count(LessonBooking.id)).where(
            LessonBooking.learner_id == learner_id,
            LessonBooking.status == LessonStatus.CANCELLED,
            LessonBooking.credit_policy_applied == "consumed",
        )
        reserved_or_used = int(db.execute(used_stmt).scalar_one()) + int(
            db.execute(late_cancel_stmt).scalar_one()
        )
        available = max(0, total_allocated - reserved_or_used)
        return CreditAvailability(
            has_credits=available > 0,
            available_credits=available,
            total_allocated=total_allocated,
            consumed_or_reserved=reserved_or_used,
            enrollment_id=selected_enrollment_id,
        )

    def reserve_credit(
        self,
        db: Session,
        learner_id: UUID,
        booking_id: UUID,
        enrollment_id: Optional[UUID] = None,
    ) -> CreditTransactionResult:
        ref = f"CRD-RES-{str(uuid4())[:8].upper()}"
        logger.info(
            "credit_reserved ref=%s learner_id=%s booking_id=%s enrollment_id=%s",
            ref,
            learner_id,
            booking_id,
            enrollment_id,
        )
        return CreditTransactionResult(
            reference=ref,
            delta=-1,
            reason="lesson_booking_reserved",
            metadata={"learner_id": str(learner_id), "booking_id": str(booking_id)},
        )

    def restore_credit(
        self,
        db: Session,
        learner_id: UUID,
        booking_id: UUID,
        reason: str,
        waived_by_school: bool = False,
    ) -> CreditTransactionResult:
        prefix = "CRD-SCH" if waived_by_school else "CRD-RST"
        ref = f"{prefix}-{str(uuid4())[:8].upper()}"
        logger.info(
            "credit_restored ref=%s learner_id=%s booking_id=%s school_waived=%s reason=%s",
            ref,
            learner_id,
            booking_id,
            waived_by_school,
            reason,
        )
        return CreditTransactionResult(
            reference=ref,
            delta=1,
            reason=reason,
            metadata={
                "learner_id": str(learner_id),
                "booking_id": str(booking_id),
                "school_waived": waived_by_school,
            },
        )

    def consume_credit(
        self,
        db: Session,
        learner_id: UUID,
        booking_id: UUID,
        reason: str,
    ) -> CreditTransactionResult:
        ref = f"CRD-CON-{str(uuid4())[:8].upper()}"
        logger.info(
            "credit_consumed ref=%s learner_id=%s booking_id=%s reason=%s",
            ref,
            learner_id,
            booking_id,
            reason,
        )
        return CreditTransactionResult(
            reference=ref,
            delta=-1,
            reason=reason,
            metadata={"learner_id": str(learner_id), "booking_id": str(booking_id)},
        )


class NotificationServiceContract(Protocol):
    def notify_user(
        self,
        user_id: Optional[UUID],
        event_type: str,
        title: str,
        body: str,
        metadata: Optional[dict[str, Any]] = None,
    ) -> None: ...


class LoggingNotificationAdapter:
    """Default adapter emitting structured events for the shared notification bus."""

    def notify_user(
        self,
        user_id: Optional[UUID],
        event_type: str,
        title: str,
        body: str,
        metadata: Optional[dict[str, Any]] = None,
    ) -> None:
        logger.info(
            "notification event=%s user_id=%s title=%r body=%r meta=%s at=%s",
            event_type,
            user_id,
            title,
            body,
            metadata or {},
            datetime.utcnow().isoformat(),
        )


credit_service: LessonCreditServiceContract = SharedEnrollmentCreditAdapter()
notification_service: NotificationServiceContract = LoggingNotificationAdapter()
