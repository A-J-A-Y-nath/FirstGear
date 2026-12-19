"""Application and PostgreSQL database health-check endpoints."""

from fastapi import APIRouter, Response, status

from app.core.config import get_settings
from app.db.session import check_database_connection
from app.schemas.common import ApiResponse

router = APIRouter(prefix="/health", tags=["Health"])


@router.get("", response_model=ApiResponse[dict])
def get_health() -> ApiResponse[dict]:
    settings = get_settings()
    return ApiResponse(
        data={
            "status": "ok",
            "service": settings.app_name,
            "version": settings.app_version,
            "environment": settings.app_env,
        },
        message="API service is reachable.",
    )


@router.get("/db", response_model=ApiResponse[dict])
def get_database_health(response: Response) -> ApiResponse[dict]:
    try:
        check_database_connection()
        return ApiResponse(
            data={
                "status": "connected",
                "database": "postgresql",
                "mode": "postgresql",
                "detail": "PostgreSQL connection verified via SELECT 1.",
            },
            message="Database connection is healthy.",
        )
    except Exception:
        response.status_code = status.HTTP_503_SERVICE_UNAVAILABLE
        return ApiResponse(
            success=False,
            data={
                "status": "unavailable",
                "database": "postgresql",
                "mode": "postgresql",
                "detail": "Unable to establish a connection to PostgreSQL. Verify DATABASE_URL and database availability.",
            },
            message="Database connection failed.",
        )
