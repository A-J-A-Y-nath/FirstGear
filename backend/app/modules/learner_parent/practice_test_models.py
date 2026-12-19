"""SQLAlchemy 2.0 ORM models for Online Practice Tests (Person 4)."""

from datetime import datetime
from decimal import Decimal
from enum import Enum as PyEnum
from typing import Any, List, Optional
from uuid import UUID

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    Enum,
    ForeignKey,
    Index,
    Integer,
    JSON,
    Numeric,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, GUID, TimestampMixin, UUIDPrimaryKeyMixin
from app.utils.datetime import utc_now


class QuestionCategory(str, PyEnum):
    ROAD_SIGNS = "road_signs"
    TRAFFIC_SIGNALS = "traffic_signals"
    TRAFFIC_RULES = "traffic_rules"
    ROAD_SAFETY = "road_safety"
    VEHICLE_KNOWLEDGE = "vehicle_knowledge"


class QuestionDifficulty(str, PyEnum):
    EASY = "easy"
    MEDIUM = "medium"
    HARD = "hard"


class AttemptStatus(str, PyEnum):
    IN_PROGRESS = "in_progress"
    SUBMITTED = "submitted"


def _enum_values(enum_cls: type[PyEnum]) -> list[str]:
    return [member.value for member in enum_cls]


class PracticeQuestion(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "practice_questions"
    __table_args__ = (
        Index("ix_practice_questions_category", "category"),
        Index("ix_practice_questions_difficulty", "difficulty"),
        Index("ix_practice_questions_is_active", "is_active"),
        Index("ix_practice_questions_created_by", "created_by_user_id"),
    )

    category: Mapped[QuestionCategory] = mapped_column(
        Enum(
            QuestionCategory,
            name="practice_question_category_enum",
            native_enum=False,
            length=32,
            values_callable=_enum_values,
        ),
        nullable=False,
    )
    difficulty: Mapped[QuestionDifficulty] = mapped_column(
        Enum(
            QuestionDifficulty,
            name="practice_question_difficulty_enum",
            native_enum=False,
            length=16,
            values_callable=_enum_values,
        ),
        nullable=False,
        default=QuestionDifficulty.EASY,
    )
    question_text: Mapped[str] = mapped_column(Text, nullable=False)
    image_url: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    explanation: Mapped[str] = mapped_column(Text, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_by_user_id: Mapped[UUID] = mapped_column(
        GUID(),
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
    )

    options: Mapped[List["PracticeQuestionOption"]] = relationship(
        back_populates="question",
        cascade="all, delete-orphan",
        order_by="PracticeQuestionOption.display_order",
    )


class PracticeQuestionOption(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "practice_question_options"
    __table_args__ = (
        UniqueConstraint("question_id", "option_label", name="uq_practice_question_option_label"),
        Index("ix_practice_question_options_question_id", "question_id"),
    )

    question_id: Mapped[UUID] = mapped_column(
        GUID(),
        ForeignKey("practice_questions.id", ondelete="CASCADE"),
        nullable=False,
    )
    option_label: Mapped[str] = mapped_column(String(8), nullable=False)
    option_text: Mapped[str] = mapped_column(String(500), nullable=False)
    is_correct: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    display_order: Mapped[int] = mapped_column(Integer, default=0, nullable=False)

    question: Mapped[PracticeQuestion] = relationship(back_populates="options")


class PracticeTestTemplate(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "practice_test_templates"
    __table_args__ = (
        CheckConstraint("question_count >= 1 AND question_count <= 100", name="ck_template_question_count"),
        CheckConstraint("pass_percentage >= 0 AND pass_percentage <= 100", name="ck_template_pass_percentage"),
        CheckConstraint(
            "time_limit_minutes IS NULL OR (time_limit_minutes >= 1 AND time_limit_minutes <= 180)",
            name="ck_template_time_limit",
        ),
        Index("ix_practice_test_templates_is_active", "is_active"),
        Index("ix_practice_test_templates_category", "category"),
    )

    title: Mapped[str] = mapped_column(String(160), nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    category: Mapped[Optional[QuestionCategory]] = mapped_column(
        Enum(
            QuestionCategory,
            name="practice_template_category_enum",
            native_enum=False,
            length=32,
            values_callable=_enum_values,
        ),
        nullable=True,
    )
    difficulty: Mapped[Optional[QuestionDifficulty]] = mapped_column(
        Enum(
            QuestionDifficulty,
            name="practice_template_difficulty_enum",
            native_enum=False,
            length=16,
            values_callable=_enum_values,
        ),
        nullable=True,
    )
    question_count: Mapped[int] = mapped_column(Integer, nullable=False, default=10)
    pass_percentage: Mapped[Decimal] = mapped_column(
        Numeric(5, 2),
        nullable=False,
        default=Decimal("60.00"),
    )
    time_limit_minutes: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_by_user_id: Mapped[UUID] = mapped_column(
        GUID(),
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
    )


class PracticeTestAttempt(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "practice_test_attempts"
    __table_args__ = (
        CheckConstraint("total_questions >= 1", name="ck_attempt_total_questions"),
        CheckConstraint(
            "score_percentage IS NULL OR (score_percentage >= 0 AND score_percentage <= 100)",
            name="ck_attempt_score_percentage",
        ),
        Index("ix_practice_test_attempts_user_id", "user_id"),
        Index("ix_practice_test_attempts_status", "status"),
        Index("ix_practice_test_attempts_template_id", "template_id"),
        Index("ix_practice_test_attempts_started_at", "started_at"),
    )

    user_id: Mapped[UUID] = mapped_column(
        GUID(),
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
    )
    template_id: Mapped[Optional[UUID]] = mapped_column(
        GUID(),
        ForeignKey("practice_test_templates.id", ondelete="SET NULL"),
        nullable=True,
    )
    title_snapshot: Mapped[str] = mapped_column(String(160), nullable=False)
    category_filter: Mapped[Optional[QuestionCategory]] = mapped_column(
        Enum(
            QuestionCategory,
            name="practice_attempt_category_enum",
            native_enum=False,
            length=32,
            values_callable=_enum_values,
        ),
        nullable=True,
    )
    difficulty_filter: Mapped[Optional[QuestionDifficulty]] = mapped_column(
        Enum(
            QuestionDifficulty,
            name="practice_attempt_difficulty_enum",
            native_enum=False,
            length=16,
            values_callable=_enum_values,
        ),
        nullable=True,
    )
    status: Mapped[AttemptStatus] = mapped_column(
        Enum(
            AttemptStatus,
            name="practice_attempt_status_enum",
            native_enum=False,
            length=16,
            values_callable=_enum_values,
        ),
        nullable=False,
        default=AttemptStatus.IN_PROGRESS,
    )
    total_questions: Mapped[int] = mapped_column(Integer, nullable=False)
    pass_percentage_snapshot: Mapped[Decimal] = mapped_column(
        Numeric(5, 2),
        nullable=False,
        default=Decimal("60.00"),
    )
    correct_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    incorrect_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    unanswered_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    score_percentage: Mapped[Optional[Decimal]] = mapped_column(Numeric(5, 2), nullable=True)
    passed_internal_check: Mapped[Optional[bool]] = mapped_column(Boolean, nullable=True)
    was_timed_out: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    time_limit_minutes: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    expires_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    submitted_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)

    answers: Mapped[List["PracticeTestAttemptAnswer"]] = relationship(
        back_populates="attempt",
        cascade="all, delete-orphan",
        order_by="PracticeTestAttemptAnswer.question_order",
    )


class PracticeTestAttemptAnswer(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "practice_test_attempt_answers"
    __table_args__ = (
        UniqueConstraint("attempt_id", "question_order", name="uq_attempt_question_order"),
        Index("ix_attempt_answers_attempt_id", "attempt_id"),
        Index("ix_attempt_answers_question_id", "question_id"),
        Index("ix_attempt_answers_category", "category_snapshot"),
    )

    attempt_id: Mapped[UUID] = mapped_column(
        GUID(),
        ForeignKey("practice_test_attempts.id", ondelete="CASCADE"),
        nullable=False,
    )
    question_id: Mapped[Optional[UUID]] = mapped_column(
        GUID(),
        ForeignKey("practice_questions.id", ondelete="SET NULL"),
        nullable=True,
    )
    question_order: Mapped[int] = mapped_column(Integer, nullable=False)

    # Immutable snapshots so future question edits never corrupt past attempt reviews
    category_snapshot: Mapped[QuestionCategory] = mapped_column(
        Enum(
            QuestionCategory,
            name="practice_answer_category_enum",
            native_enum=False,
            length=32,
            values_callable=_enum_values,
        ),
        nullable=False,
    )
    difficulty_snapshot: Mapped[QuestionDifficulty] = mapped_column(
        Enum(
            QuestionDifficulty,
            name="practice_answer_difficulty_enum",
            native_enum=False,
            length=16,
            values_callable=_enum_values,
        ),
        nullable=False,
    )
    question_text_snapshot: Mapped[str] = mapped_column(Text, nullable=False)
    image_url_snapshot: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    options_snapshot: Mapped[list[dict[str, Any]]] = mapped_column(JSON, nullable=False)
    correct_option_label_snapshot: Mapped[str] = mapped_column(String(8), nullable=False)
    correct_option_text_snapshot: Mapped[str] = mapped_column(String(500), nullable=False)
    explanation_snapshot: Mapped[str] = mapped_column(Text, nullable=False)

    # Learner's response (populated upon submit)
    selected_option_label: Mapped[Optional[str]] = mapped_column(String(8), nullable=True)
    selected_option_text_snapshot: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    is_correct: Mapped[Optional[bool]] = mapped_column(Boolean, nullable=True)

    attempt: Mapped[PracticeTestAttempt] = relationship(back_populates="answers")