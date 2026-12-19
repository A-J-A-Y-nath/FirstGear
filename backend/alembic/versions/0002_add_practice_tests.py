"""Add online practice test tables.

Revision ID: 0002_add_practice_tests
Revises: 0001_initial_users_and_tokens
Create Date: 2026-12-19 00:00:00+00:00
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision: str = "0002_add_practice_tests"
down_revision: Union[str, None] = "0001_initial_users_and_tokens"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

CATEGORY_VALUES = (
    "road_signs",
    "traffic_signals",
    "traffic_rules",
    "road_safety",
    "vehicle_knowledge",
)
DIFFICULTY_VALUES = ("easy", "medium", "hard")
ATTEMPT_STATUS_VALUES = ("in_progress", "submitted")


def upgrade() -> None:
    op.create_table(
        "practice_questions",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column(
            "category",
            sa.Enum(
                *CATEGORY_VALUES,
                name="practice_question_category_enum",
                native_enum=False,
                length=32,
            ),
            nullable=False,
        ),
        sa.Column(
            "difficulty",
            sa.Enum(
                *DIFFICULTY_VALUES,
                name="practice_question_difficulty_enum",
                native_enum=False,
                length=16,
            ),
            nullable=False,
            server_default="easy",
        ),
        sa.Column("question_text", sa.Text(), nullable=False),
        sa.Column("image_url", sa.String(length=500), nullable=True),
        sa.Column("explanation", sa.Text(), nullable=False),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("created_by_user_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.ForeignKeyConstraint(["created_by_user_id"], ["users.id"], ondelete="RESTRICT"),
    )
    op.create_index("ix_practice_questions_category", "practice_questions", ["category"])
    op.create_index("ix_practice_questions_difficulty", "practice_questions", ["difficulty"])
    op.create_index("ix_practice_questions_is_active", "practice_questions", ["is_active"])
    op.create_index("ix_practice_questions_created_by", "practice_questions", ["created_by_user_id"])

    op.create_table(
        "practice_question_options",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("question_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("option_label", sa.String(length=8), nullable=False),
        sa.Column("option_text", sa.String(length=500), nullable=False),
        sa.Column("is_correct", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("display_order", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.ForeignKeyConstraint(["question_id"], ["practice_questions.id"], ondelete="CASCADE"),
        sa.UniqueConstraint("question_id", "option_label", name="uq_practice_question_option_label"),
    )
    op.create_index("ix_practice_question_options_question_id", "practice_question_options", ["question_id"])

    op.create_table(
        "practice_test_templates",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("title", sa.String(length=160), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column(
            "category",
            sa.Enum(
                *CATEGORY_VALUES,
                name="practice_template_category_enum",
                native_enum=False,
                length=32,
            ),
            nullable=True,
        ),
        sa.Column(
            "difficulty",
            sa.Enum(
                *DIFFICULTY_VALUES,
                name="practice_template_difficulty_enum",
                native_enum=False,
                length=16,
            ),
            nullable=True,
        ),
        sa.Column("question_count", sa.Integer(), nullable=False, server_default="10"),
        sa.Column("pass_percentage", sa.Numeric(5, 2), nullable=False, server_default="60.00"),
        sa.Column("time_limit_minutes", sa.Integer(), nullable=True),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("created_by_user_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.ForeignKeyConstraint(["created_by_user_id"], ["users.id"], ondelete="RESTRICT"),
        sa.CheckConstraint("question_count >= 1 AND question_count <= 100", name="ck_template_question_count"),
        sa.CheckConstraint("pass_percentage >= 0 AND pass_percentage <= 100", name="ck_template_pass_percentage"),
        sa.CheckConstraint(
            "time_limit_minutes IS NULL OR (time_limit_minutes >= 1 AND time_limit_minutes <= 180)",
            name="ck_template_time_limit",
        ),
    )
    op.create_index("ix_practice_test_templates_is_active", "practice_test_templates", ["is_active"])
    op.create_index("ix_practice_test_templates_category", "practice_test_templates", ["category"])

    op.create_table(
        "practice_test_attempts",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("template_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("title_snapshot", sa.String(length=160), nullable=False),
        sa.Column(
            "category_filter",
            sa.Enum(
                *CATEGORY_VALUES,
                name="practice_attempt_category_enum",
                native_enum=False,
                length=32,
            ),
            nullable=True,
        ),
        sa.Column(
            "difficulty_filter",
            sa.Enum(
                *DIFFICULTY_VALUES,
                name="practice_attempt_difficulty_enum",
                native_enum=False,
                length=16,
            ),
            nullable=True,
        ),
        sa.Column(
            "status",
            sa.Enum(
                *ATTEMPT_STATUS_VALUES,
                name="practice_attempt_status_enum",
                native_enum=False,
                length=16,
            ),
            nullable=False,
            server_default="in_progress",
        ),
        sa.Column("total_questions", sa.Integer(), nullable=False),
        sa.Column("pass_percentage_snapshot", sa.Numeric(5, 2), nullable=False, server_default="60.00"),
        sa.Column("correct_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("incorrect_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("unanswered_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("score_percentage", sa.Numeric(5, 2), nullable=True),
        sa.Column("passed_internal_check", sa.Boolean(), nullable=True),
        sa.Column("was_timed_out", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("time_limit_minutes", sa.Integer(), nullable=True),
        sa.Column("started_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("submitted_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["template_id"], ["practice_test_templates.id"], ondelete="SET NULL"),
        sa.CheckConstraint("total_questions >= 1", name="ck_attempt_total_questions"),
        sa.CheckConstraint(
            "score_percentage IS NULL OR (score_percentage >= 0 AND score_percentage <= 100)",
            name="ck_attempt_score_percentage",
        ),
    )
    op.create_index("ix_practice_test_attempts_user_id", "practice_test_attempts", ["user_id"])
    op.create_index("ix_practice_test_attempts_status", "practice_test_attempts", ["status"])
    op.create_index("ix_practice_test_attempts_template_id", "practice_test_attempts", ["template_id"])
    op.create_index("ix_practice_test_attempts_started_at", "practice_test_attempts", ["started_at"])

    op.create_table(
        "practice_test_attempt_answers",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("attempt_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("question_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("question_order", sa.Integer(), nullable=False),
        sa.Column(
            "category_snapshot",
            sa.Enum(
                *CATEGORY_VALUES,
                name="practice_answer_category_enum",
                native_enum=False,
                length=32,
            ),
            nullable=False,
        ),
        sa.Column(
            "difficulty_snapshot",
            sa.Enum(
                *DIFFICULTY_VALUES,
                name="practice_answer_difficulty_enum",
                native_enum=False,
                length=16,
            ),
            nullable=False,
        ),
        sa.Column("question_text_snapshot", sa.Text(), nullable=False),
        sa.Column("image_url_snapshot", sa.String(length=500), nullable=True),
        sa.Column("options_snapshot", sa.JSON(), nullable=False),
        sa.Column("correct_option_label_snapshot", sa.String(length=8), nullable=False),
        sa.Column("correct_option_text_snapshot", sa.String(length=500), nullable=False),
        sa.Column("explanation_snapshot", sa.Text(), nullable=False),
        sa.Column("selected_option_label", sa.String(length=8), nullable=True),
        sa.Column("selected_option_text_snapshot", sa.String(length=500), nullable=True),
        sa.Column("is_correct", sa.Boolean(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.ForeignKeyConstraint(["attempt_id"], ["practice_test_attempts.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["question_id"], ["practice_questions.id"], ondelete="SET NULL"),
        sa.UniqueConstraint("attempt_id", "question_order", name="uq_attempt_question_order"),
    )
    op.create_index("ix_attempt_answers_attempt_id", "practice_test_attempt_answers", ["attempt_id"])
    op.create_index("ix_attempt_answers_question_id", "practice_test_attempt_answers", ["question_id"])
    op.create_index("ix_attempt_answers_category", "practice_test_attempt_answers", ["category_snapshot"])


def downgrade() -> None:
    op.drop_index("ix_attempt_answers_category", table_name="practice_test_attempt_answers")
    op.drop_index("ix_attempt_answers_question_id", table_name="practice_test_attempt_answers")
    op.drop_index("ix_attempt_answers_attempt_id", table_name="practice_test_attempt_answers")
    op.drop_table("practice_test_attempt_answers")

    op.drop_index("ix_practice_test_attempts_started_at", table_name="practice_test_attempts")
    op.drop_index("ix_practice_test_attempts_template_id", table_name="practice_test_attempts")
    op.drop_index("ix_practice_test_attempts_status", table_name="practice_test_attempts")
    op.drop_index("ix_practice_test_attempts_user_id", table_name="practice_test_attempts")
    op.drop_table("practice_test_attempts")

    op.drop_index("ix_practice_test_templates_category", table_name="practice_test_templates")
    op.drop_index("ix_practice_test_templates_is_active", table_name="practice_test_templates")
    op.drop_table("practice_test_templates")

    op.drop_index("ix_practice_question_options_question_id", table_name="practice_question_options")
    op.drop_table("practice_question_options")

    op.drop_index("ix_practice_questions_created_by", table_name="practice_questions")
    op.drop_index("ix_practice_questions_is_active", table_name="practice_questions")
    op.drop_index("ix_practice_questions_difficulty", table_name="practice_questions")
    op.drop_index("ix_practice_questions_category", table_name="practice_questions")
    op.drop_table("practice_questions")