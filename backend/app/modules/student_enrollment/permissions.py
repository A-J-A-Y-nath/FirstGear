"""Module-level role and ownership permission checks.

Reuses shared UserRole values and AppError; never bypasses core auth dependencies.
"""

from fastapi import status

from app.core.exceptions import AppError
from app.core.roles import UserRole
from app.models.user import User
from app.modules.student_enrollment.models import Enrollment, Learner


def is_admin_or_staff(user: User) -> bool:
    return user.role in (UserRole.ADMIN_OWNER, UserRole.OFFICE_STAFF)


def ensure_can_view_learner(user: User, learner: Learner) -> None:
    if is_admin_or_staff(user):
        return
    if user.role == UserRole.LEARNER_PARENT and learner.user_id == user.id:
        return
    if user.role == UserRole.INSTRUCTOR and learner.assigned_instructor_id == user.id:
        return
    raise AppError(
        code="FORBIDDEN",
        message="You do not have permission to view this learner profile.",
        status_code=status.HTTP_403_FORBIDDEN,
    )


def ensure_can_access_learner_documents(user: User, learner: Learner) -> None:
    """Private KYC documents are strictly limited to Admin, Office Staff, and owning Learner/Parent.

    Instructors cannot access identity/address proof binaries.
    """
    if is_admin_or_staff(user):
        return
    if user.role == UserRole.LEARNER_PARENT and learner.user_id == user.id:
        return
    raise AppError(
        code="FORBIDDEN",
        message="You do not have permission to access documents for this learner.",
        status_code=status.HTTP_403_FORBIDDEN,
    )


def ensure_can_view_enrollment(user: User, enrollment: Enrollment) -> None:
    if is_admin_or_staff(user):
        return
    if user.role == UserRole.LEARNER_PARENT and enrollment.learner.user_id == user.id:
        return
    if user.role == UserRole.INSTRUCTOR and enrollment.assigned_instructor_id == user.id:
        return
    raise AppError(
        code="FORBIDDEN",
        message="You do not have permission to view this enrollment.",
        status_code=status.HTTP_403_FORBIDDEN,
    )
