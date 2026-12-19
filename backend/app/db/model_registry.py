"""Central SQLAlchemy model registry for Alembic autogenerate.

INTEGRATION RULE:
When a developer adds a new model inside `app/modules/<module>/models.py`,
import it here so Alembic detects schema changes reliably.
"""

from app.models.revoked_token import RevokedToken  # noqa: F401
from app.models.user import User  # noqa: F401
from app.modules.student_enrollment.models import (  # noqa: F401
    Course,
    DocumentTypeConfig,
    Enquiry,
    EnquiryFollowUp,
    Enrollment,
    Learner,
    LearnerDocument,
    TrialLesson,
)

# Future module model imports:
# from app.modules.admin.models import ...
# from app.modules.office_staff.models import ...
# from app.modules.instructor.models import ...
# from app.modules.learner_parent.models import ...
