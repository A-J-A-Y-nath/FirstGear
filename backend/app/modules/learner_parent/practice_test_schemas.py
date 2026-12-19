"""Pydantic v2 request/response schemas for Online Practice Tests."""

from datetime import datetime
from decimal import Decimal
from typing import List, Optional
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.modules.learner_parent.practice_test_models import (
    AttemptStatus,
    QuestionCategory,
    QuestionDifficulty,
)

READINESS_DISCLAIMER = (
    "Internal training readiness indicator only. Practice test results are not "
    "an official RTO certification or licence guarantee."
)


def _validate_safe_image_url(value: Optional[str]) -> Optional[str]:
    if value is None:
        return None
    cleaned = value.strip()
    if not cleaned:
        return None
    if not (
        cleaned.startswith("https://")
        or cleaned.startswith("http://")
        or cleaned.startswith("/")
    ):
        raise ValueError("image_url must start with https://, http://, or /.")
    return cleaned


class QuestionOptionInput(BaseModel):
    option_label: str = Field(..., min_length=1, max_length=8, description="e.g. A, B, C, D")
    option_text: str = Field(..., min_length=1, max_length=500)
    is_correct: bool = False

    @field_validator("option_label")
    @classmethod
    def normalize_label(cls, value: str) -> str:
        cleaned = value.strip().upper()
        if not cleaned:
            raise ValueError("option_label cannot be blank.")
        return cleaned

    @field_validator("option_text")
    @classmethod
    def strip_text(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("option_text cannot be blank.")
        return cleaned


class QuestionOptionRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    option_label: str
    option_text: str
    is_correct: bool
    display_order: int


class QuestionOptionPublic(BaseModel):
    """Option shape returned during an active attempt (never reveals is_correct)."""

    option_label: str
    option_text: str


class QuestionCreate(BaseModel):
    category: QuestionCategory
    difficulty: QuestionDifficulty = QuestionDifficulty.EASY
    question_text: str = Field(..., min_length=5, max_length=2000)
    image_url: Optional[str] = Field(default=None, max_length=500)
    explanation: str = Field(..., min_length=3, max_length=2000)
    options: List[QuestionOptionInput] = Field(..., min_length=2, max_length=6)

    @field_validator("question_text", "explanation")
    @classmethod
    def strip_required_text(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Field cannot be blank.")
        return cleaned

    @field_validator("image_url")
    @classmethod
    def validate_image_url(cls, value: Optional[str]) -> Optional[str]:
        return _validate_safe_image_url(value)

    @model_validator(mode="after")
    def validate_options(self) -> "QuestionCreate":
        labels = [opt.option_label for opt in self.options]
        if len(set(labels)) != len(labels):
            raise ValueError("Option labels must be unique within a question.")
        correct_count = sum(1 for opt in self.options if opt.is_correct)
        if correct_count != 1:
            raise ValueError("Exactly one option must be marked as correct.")
        return self


class QuestionUpdate(BaseModel):
    category: Optional[QuestionCategory] = None
    difficulty: Optional[QuestionDifficulty] = None
    question_text: Optional[str] = Field(default=None, min_length=5, max_length=2000)
    image_url: Optional[str] = Field(default=None, max_length=500)
    explanation: Optional[str] = Field(default=None, min_length=3, max_length=2000)
    is_active: Optional[bool] = None
    options: Optional[List[QuestionOptionInput]] = Field(default=None, min_length=2, max_length=6)

    @field_validator("image_url")
    @classmethod
    def validate_image_url(cls, value: Optional[str]) -> Optional[str]:
        return _validate_safe_image_url(value)

    @model_validator(mode="after")
    def validate_options(self) -> "QuestionUpdate":
        if self.options is not None:
            labels = [opt.option_label for opt in self.options]
            if len(set(labels)) != len(labels):
                raise ValueError("Option labels must be unique within a question.")
            correct_count = sum(1 for opt in self.options if opt.is_correct)
            if correct_count != 1:
                raise ValueError("Exactly one option must be marked as correct.")
        return self


class QuestionRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    category: QuestionCategory
    difficulty: QuestionDifficulty
    question_text: str
    image_url: Optional[str]
    explanation: str
    is_active: bool
    created_by_user_id: UUID
    created_at: datetime
    updated_at: datetime
    options: List[QuestionOptionRead]


class TemplateCreate(BaseModel):
    title: str = Field(..., min_length=3, max_length=160)
    description: Optional[str] = Field(default=None, max_length=1000)
    category: Optional[QuestionCategory] = None
    difficulty: Optional[QuestionDifficulty] = None
    question_count: int = Field(default=10, ge=1, le=100)
    pass_percentage: Decimal = Field(default=Decimal("60.00"), ge=Decimal("0"), le=Decimal("100"))
    time_limit_minutes: Optional[int] = Field(default=None, ge=1, le=180)


class TemplateUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=3, max_length=160)
    description: Optional[str] = Field(default=None, max_length=1000)
    category: Optional[QuestionCategory] = None
    difficulty: Optional[QuestionDifficulty] = None
    question_count: Optional[int] = Field(default=None, ge=1, le=100)
    pass_percentage: Optional[Decimal] = Field(default=None, ge=Decimal("0"), le=Decimal("100"))
    time_limit_minutes: Optional[int] = Field(default=None, ge=1, le=180)
    is_active: Optional[bool] = None


class TemplateRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    title: str
    description: Optional[str]
    category: Optional[QuestionCategory]
    difficulty: Optional[QuestionDifficulty]
    question_count: int
    pass_percentage: Decimal
    time_limit_minutes: Optional[int]
    is_active: bool
    created_by_user_id: UUID
    created_at: datetime
    updated_at: datetime


class AttemptStartRequest(BaseModel):
    """Start from a saved template OR build a custom quick practice session."""

    template_id: Optional[UUID] = None
    title: Optional[str] = Field(default=None, min_length=3, max_length=160)
    category: Optional[QuestionCategory] = None
    difficulty: Optional[QuestionDifficulty] = None
    question_count: Optional[int] = Field(default=None, ge=1, le=100)
    pass_percentage: Optional[Decimal] = Field(default=None, ge=Decimal("0"), le=Decimal("100"))
    time_limit_minutes: Optional[int] = Field(default=None, ge=1, le=180)


class AnswerSubmissionItem(BaseModel):
    question_order: int = Field(..., ge=1)
    selected_option_label: Optional[str] = Field(default=None, max_length=8)

    @field_validator("selected_option_label")
    @classmethod
    def normalize_selected_label(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        cleaned = value.strip().upper()
        return cleaned or None


class AttemptSubmitRequest(BaseModel):
    answers: List[AnswerSubmissionItem] = Field(default_factory=list)


class AttemptAnswerItemRead(BaseModel):
    """Safe question representation: reveals answers/explanation ONLY after submission."""

    question_order: int
    category: QuestionCategory
    difficulty: QuestionDifficulty
    question_text: str
    image_url: Optional[str]
    options: List[QuestionOptionPublic]
    selected_option_label: Optional[str] = None
    selected_option_text: Optional[str] = None
    is_correct: Optional[bool] = None
    correct_option_label: Optional[str] = None
    correct_option_text: Optional[str] = None
    explanation: Optional[str] = None


class AttemptSummaryRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    user_id: UUID
    template_id: Optional[UUID]
    title_snapshot: str
    category_filter: Optional[QuestionCategory]
    difficulty_filter: Optional[QuestionDifficulty]
    status: AttemptStatus
    total_questions: int
    pass_percentage_snapshot: Decimal
    correct_count: int
    incorrect_count: int
    unanswered_count: int
    score_percentage: Optional[Decimal]
    passed_internal_check: Optional[bool]
    was_timed_out: bool
    time_limit_minutes: Optional[int]
    started_at: datetime
    expires_at: Optional[datetime]
    submitted_at: Optional[datetime]


class AttemptDetailRead(AttemptSummaryRead):
    answers: List[AttemptAnswerItemRead]
    readiness_disclaimer: str = READINESS_DISCLAIMER


class CategoryPerformanceRead(BaseModel):
    category: QuestionCategory
    total_answered: int
    correct_count: int
    incorrect_count: int
    unanswered_count: int
    accuracy_percentage: Decimal
    is_weak_area: bool


class LearnerReadinessRead(BaseModel):
    user_id: UUID
    total_submitted_attempts: int
    passed_attempts: int
    failed_attempts: int
    average_score_percentage: Optional[Decimal]
    best_score_percentage: Optional[Decimal]
    readiness_level: str
    weak_categories: List[QuestionCategory]
    category_breakdown: List[CategoryPerformanceRead]
    readiness_disclaimer: str = READINESS_DISCLAIMER