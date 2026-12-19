"""Shared API response envelope schemas."""

from typing import Any, Generic, Optional, TypeVar

from pydantic import BaseModel, Field

from app.utils.datetime import utc_now

T = TypeVar("T")


class ResponseMeta(BaseModel):
    timestamp: str = Field(default_factory=lambda: utc_now().isoformat())


class ApiResponse(BaseModel, Generic[T]):
    success: bool = True
    data: T
    message: Optional[str] = None
    meta: ResponseMeta = Field(default_factory=ResponseMeta)


class ApiErrorDetail(BaseModel):
    code: str
    message: str
    details: Optional[Any] = None


class ApiErrorResponse(BaseModel):
    success: bool = False
    error: ApiErrorDetail
    meta: ResponseMeta = Field(default_factory=ResponseMeta)
