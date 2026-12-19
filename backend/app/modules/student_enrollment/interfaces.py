"""Integration contracts for external Finance and Lesson Credit services.

This module intentionally does NOT implement:
- A payment gateway / GST invoicing ledger (owned by the Finance module)
- An independent lesson credit balance / deduction system (owned by Scheduling/Credits)

Instead, enrollments call these documented Protocol interfaces so the real
shared services can be swapped in via dependency injection once implemented.
"""

from dataclasses import dataclass
from decimal import Decimal
from typing import Optional, Protocol
from uuid import UUID

from app.modules.student_enrollment.constants import FinanceSyncStatus, InitialPaymentMethod


@dataclass(frozen=True)
class FinanceEnrollmentChargeRequest:
    enrollment_id: UUID
    enrollment_code: str
    learner_id: UUID
    learner_code: str
    course_code: str
    course_fee_inr: Decimal
    govt_fee_estimate_inr: Decimal
    discount_inr: Decimal
    initial_payment_amount_inr: Decimal
    initial_payment_method: Optional[InitialPaymentMethod]
    initial_payment_reference: Optional[str]


@dataclass(frozen=True)
class FinanceSyncResult:
    invoice_ref: Optional[str]
    sync_status: FinanceSyncStatus


@dataclass(frozen=True)
class CreditAllocationRequest:
    enrollment_id: UUID
    enrollment_code: str
    learner_id: UUID
    course_code: str
    lesson_count: int
    lesson_duration_minutes: int


@dataclass(frozen=True)
class CreditAllocationResult:
    allocated_credits: int
    allocation_ref: str


class FinanceBillingAdapter(Protocol):
    """Contract implemented by the shared Finance & GST Billing module."""

    def record_enrollment_charge(
        self,
        request: FinanceEnrollmentChargeRequest,
    ) -> FinanceSyncResult: ...


class LessonCreditServiceAdapter(Protocol):
    """Contract implemented by the shared Scheduling / Lesson Credit service."""

    def allocate_credits(
        self,
        request: CreditAllocationRequest,
    ) -> CreditAllocationResult: ...


class PendingFinanceBillingAdapter:
    """Default adapter used until the shared Finance API service is connected."""

    def record_enrollment_charge(
        self,
        request: FinanceEnrollmentChargeRequest,
    ) -> FinanceSyncResult:
        return FinanceSyncResult(
            invoice_ref=f"FIN-PENDING-{request.enrollment_code}",
            sync_status=FinanceSyncStatus.PENDING_INTEGRATION,
        )


class PendingLessonCreditServiceAdapter:
    """Default adapter emitting a handoff reference for the shared Credit service."""

    def allocate_credits(
        self,
        request: CreditAllocationRequest,
    ) -> CreditAllocationResult:
        return CreditAllocationResult(
            allocated_credits=request.lesson_count,
            allocation_ref=f"CRD-PENDING-{request.enrollment_code}",
        )


def get_finance_billing_adapter() -> FinanceBillingAdapter:
    return PendingFinanceBillingAdapter()


def get_lesson_credit_service_adapter() -> LessonCreditServiceAdapter:
    return PendingLessonCreditServiceAdapter()
