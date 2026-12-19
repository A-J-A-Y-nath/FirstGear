"""Central API v1 router registry.

INTEGRATION RULE:
Developers extend routes inside their own module's router.py. Only modify this
file when registering a brand-new top-level module prefix.
"""

from fastapi import APIRouter

from app.api.v1 import auth, health
from app.modules.admin.router import router as admin_router
from app.modules.instructor.router import router as instructor_router
from app.modules.learner_parent.router import router as learner_parent_router
from app.modules.office_staff.router import router as office_staff_router
from app.modules.scheduling_fleet.router import router as scheduling_fleet_router
from app.modules.student_enrollment.router import router as student_enrollment_router

api_v1_router = APIRouter()

# Core shared infrastructure routes
api_v1_router.include_router(health.router)
api_v1_router.include_router(auth.router)

# Developer-owned module boundaries
api_v1_router.include_router(admin_router)
api_v1_router.include_router(office_staff_router)
api_v1_router.include_router(instructor_router)
api_v1_router.include_router(learner_parent_router)
api_v1_router.include_router(student_enrollment_router)
api_v1_router.include_router(scheduling_fleet_router)
