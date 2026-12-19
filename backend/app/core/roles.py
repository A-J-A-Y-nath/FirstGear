"""Centralized role enum and permission convention for FirstGear.

NOTE: Learner and Parent intentionally share ONE role (`learner_parent`),
ONE account, ONE authentication flow, ONE permission set, and ONE dashboard.
"""

from enum import Enum
from typing import Dict, FrozenSet


class UserRole(str, Enum):
    ADMIN_OWNER = "admin_owner"
    OFFICE_STAFF = "office_staff"
    INSTRUCTOR = "instructor"
    LEARNER_PARENT = "learner_parent"


ROLE_LABELS: Dict[UserRole, str] = {
    UserRole.ADMIN_OWNER: "Admin / Owner",
    UserRole.OFFICE_STAFF: "Office Staff",
    UserRole.INSTRUCTOR: "Instructor",
    UserRole.LEARNER_PARENT: "Learner / Parent",
}

ROLE_PERMISSIONS: Dict[UserRole, FrozenSet[str]] = {
    UserRole.ADMIN_OWNER: frozenset(
        {
            "admin:access",
            "users:read",
            "users:create",
            "system:health_read",
            "office_staff:access",
            "instructor:access",
            "learner_parent:access",
        }
    ),
    UserRole.OFFICE_STAFF: frozenset(
        {
            "office_staff:access",
            "system:health_read",
        }
    ),
    UserRole.INSTRUCTOR: frozenset(
        {
            "instructor:access",
            "system:health_read",
        }
    ),
    UserRole.LEARNER_PARENT: frozenset(
        {
            "learner_parent:access",
        }
    ),
}


def has_permission(role: UserRole, permission: str) -> bool:
    """Check whether a role grants a given permission string."""
    return permission in ROLE_PERMISSIONS.get(role, frozenset())
