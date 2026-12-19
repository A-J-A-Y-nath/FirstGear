"""Environment-driven Admin/Owner account initialization script.

Usage:
    cd backend
    python -m app.scripts.seed_admin

Reads INITIAL_ADMIN_EMAIL, INITIAL_ADMIN_FULL_NAME, and INITIAL_ADMIN_PASSWORD
from environment variables (or backend/.env). Never hardcode credentials here.
"""

import sys

from app.core.config import get_settings
from app.core.roles import UserRole
from app.db.session import SessionLocal
from app.schemas.user import UserCreate
from app.services.user_service import create_user, get_user_by_email


def main() -> int:
    settings = get_settings()

    email = settings.initial_admin_email.strip().lower()
    full_name = settings.initial_admin_full_name.strip() or "School Owner"
    password = settings.initial_admin_password

    if not email or not password or password.startswith("CHANGE_ME"):
        print(
            "Error: Set INITIAL_ADMIN_EMAIL and a strong INITIAL_ADMIN_PASSWORD "
            "in backend/.env before running seed_admin.",
            file=sys.stderr,
        )
        return 1

    if len(password) < 8:
        print(
            "Error: INITIAL_ADMIN_PASSWORD must be at least 8 characters.",
            file=sys.stderr,
        )
        return 1

    db = SessionLocal()
    try:
        existing = get_user_by_email(db, email)
        if existing is not None:
            print(f"Admin account already exists for {existing.email} (id={existing.id}). No changes made.")
            return 0

        user = create_user(
            db,
            UserCreate(
                email=email,
                full_name=full_name,
                password=password,
                role=UserRole.ADMIN_OWNER,
            ),
        )
        print(f"Created Admin/Owner account: {user.email} (id={user.id})")
        return 0
    finally:
        db.close()


if __name__ == "__main__":
    raise SystemExit(main())
