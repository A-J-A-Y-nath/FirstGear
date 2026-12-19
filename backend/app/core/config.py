"""Shared application configuration loaded strictly from environment variables."""

from functools import lru_cache
import secrets
from typing import List

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Centralized application settings. Never hardcode secrets in this class."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    app_name: str = "FirstGear API"
    app_env: str = "development"
    app_version: str = "1.0.0"
    api_v1_prefix: str = "/api/v1"
    debug: bool = False

    # Database (PostgreSQL)
    database_url: str = Field(
        default="postgresql+psycopg://localhost:5432/firstgear_db",
        description="SQLAlchemy PostgreSQL connection URL loaded from DATABASE_URL.",
    )
    db_pool_size: int = 10
    db_max_overflow: int = 20
    db_echo: bool = False

    # JWT Security
    jwt_secret_key: str = Field(
        default_factory=lambda: secrets.token_urlsafe(48),
        description="HS256 signing secret loaded from JWT_SECRET_KEY.",
    )
    jwt_algorithm: str = "HS256"
    jwt_access_token_expire_minutes: int = 60

    # CORS
    cors_allowed_origins: str = "http://localhost:5173,http://localhost:3000"

    # Initial Admin/Owner setup
    initial_admin_email: str = ""
    initial_admin_full_name: str = "School Owner"
    initial_admin_password: str = ""
    allow_first_run_admin_setup: bool = True

    @field_validator("jwt_secret_key")
    @classmethod
    def validate_secret_key(cls, value: str) -> str:
        if not value or value.startswith("CHANGE_ME"):
            return secrets.token_urlsafe(48)
        return value

    @property
    def cors_origins_list(self) -> List[str]:
        return [origin.strip() for origin in self.cors_allowed_origins.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    """Return cached settings singleton."""
    return Settings()
