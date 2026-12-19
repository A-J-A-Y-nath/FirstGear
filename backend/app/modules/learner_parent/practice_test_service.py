"""Business logic and data access for Online Practice Tests (Person 4)."""

from datetime import timedelta
from decimal import Decimal, ROUND_HALF_UP
import random
from typing import Optional, Tuple
from uuid import UUID

from fastapi import status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, selectinload

from app.core.exceptions import AppError
from app.core.roles import UserRole
from app.models.user import User
from app.modules.learner_parent.practice_test_models import (
    AttemptStatus,
    PracticeQuestion,
    PracticeQuestionOption,
    PracticeTestAttempt,
    PracticeTestAttemptAnswer,
    PracticeTestTemplate,
    QuestionCategory,
    QuestionDifficulty,
)
from app.modules.learner_parent.practice_test_schemas import (
    AttemptAnswerItemRead,
    AttemptDetailRead,
    AttemptStartRequest,
    AttemptSubmitRequest,
    CategoryPerformanceRead,
    LearnerReadinessRead,
    QuestionCreate,
    QuestionOptionPublic,
    QuestionUpdate,
    TemplateCreate,
    TemplateUpdate,
)
from app.utils.datetime import ensure_utc, utc_now

TWO_DP = Decimal("0.01")
WEAK_AREA_THRESHOLD = Decimal("70.00")


def _to_percent(numerator: int, denominator: int) -> Decimal:
    if denominator <= 0:
        return Decimal("0.00")
    return (Decimal(numerator) * Decimal("100") / Decimal(denominator)).quantize(
        TWO_DP, rounding=ROUND_HALF_UP
    )


def _get_question_or_404(db: Session, question_id: UUID) -> PracticeQuestion:
    stmt = (
        select(PracticeQuestion)
        .options(selectinload(PracticeQuestion.options))
        .where(PracticeQuestion.id == question_id)
    )
    question = db.execute(stmt).scalar_one_or_none()
    if question is None:
        raise AppError(
            code="QUESTION_NOT_FOUND",
            message="Practice question was not found.",
            status_code=status.HTTP_404_NOT_FOUND,
        )
    return question


def list_questions(
    db: Session,
    page: int = 1,
    page_size: int = 20,
    category: Optional[QuestionCategory] = None,
    difficulty: Optional[QuestionDifficulty] = None,
    is_active: Optional[bool] = None,
    search: Optional[str] = None,
) -> Tuple[list[PracticeQuestion], int]:
    stmt = select(PracticeQuestion).options(selectinload(PracticeQuestion.options))
    count_stmt = select(func.count(PracticeQuestion.id))

    if category is not None:
        stmt = stmt.where(PracticeQuestion.category == category)
        count_stmt = count_stmt.where(PracticeQuestion.category == category)
    if difficulty is not None:
        stmt = stmt.where(PracticeQuestion.difficulty == difficulty)
        count_stmt = count_stmt.where(PracticeQuestion.difficulty == difficulty)
    if is_active is not None:
        stmt = stmt.where(PracticeQuestion.is_active == is_active)
        count_stmt = count_stmt.where(PracticeQuestion.is_active == is_active)
    if search and search.strip():
        pattern = f"%{search.strip().lower()}%"
        cond = or_(
            func.lower(PracticeQuestion.question_text).like(pattern),
            func.lower(PracticeQuestion.explanation).like(pattern),
        )
        stmt = stmt.where(cond)
        count_stmt = count_stmt.where(cond)

    total = int(db.execute(count_stmt).scalar_one())
    offset = (page - 1) * page_size
    stmt = stmt.order_by(PracticeQuestion.created_at.desc()).offset(offset).limit(page_size)
    items = list(db.execute(stmt).scalars().all())
    return items, total


def create_question(db: Session, payload: QuestionCreate, actor: User) -> PracticeQuestion:
    question = PracticeQuestion(
        category=payload.category,
        difficulty=payload.difficulty,
        question_text=payload.question_text,
        image_url=payload.image_url,
        explanation=payload.explanation,
        is_active=True,
        created_by_user_id=actor.id,
    )
    for idx, opt in enumerate(payload.options):
        question.options.append(
            PracticeQuestionOption(
                option_label=opt.option_label,
                option_text=opt.option_text,
                is_correct=opt.is_correct,
                display_order=idx,
            )
        )
    db.add(question)
    db.commit()
    return _get_question_or_404(db, question.id)


def get_question(db: Session, question_id: UUID) -> PracticeQuestion:
    return _get_question_or_404(db, question_id)


def update_question(db: Session, question_id: UUID, payload: QuestionUpdate) -> PracticeQuestion:
    question = _get_question_or_404(db, question_id)

    if payload.category is not None:
        question.category = payload.category
    if payload.difficulty is not None:
        question.difficulty = payload.difficulty
    if payload.question_text is not None:
        question.question_text = payload.question_text.strip()
    if payload.image_url is not None or "image_url" in payload.model_fields_set:
        question.image_url = payload.image_url
    if payload.explanation is not None:
        question.explanation = payload.explanation.strip()
    if payload.is_active is not None:
        question.is_active = payload.is_active

    if payload.options is not None:
        question.options.clear()
        db.flush()
        for idx, opt in enumerate(payload.options):
            question.options.append(
                PracticeQuestionOption(
                    option_label=opt.option_label,
                    option_text=opt.option_text,
                    is_correct=opt.is_correct,
                    display_order=idx,
                )
            )

    db.commit()
    return _get_question_or_404(db, question.id)


def archive_question(db: Session, question_id: UUID) -> PracticeQuestion:
    question = _get_question_or_404(db, question_id)
    question.is_active = False
    db.commit()
    return _get_question_or_404(db, question.id)


def list_templates(
    db: Session,
    page: int = 1,
    page_size: int = 20,
    include_inactive: bool = False,
    category: Optional[QuestionCategory] = None,
) -> Tuple[list[PracticeTestTemplate], int]:
    stmt = select(PracticeTestTemplate)
    count_stmt = select(func.count(PracticeTestTemplate.id))

    if not include_inactive:
        stmt = stmt.where(PracticeTestTemplate.is_active.is_(True))
        count_stmt = count_stmt.where(PracticeTestTemplate.is_active.is_(True))
    if category is not None:
        stmt = stmt.where(PracticeTestTemplate.category == category)
        count_stmt = count_stmt.where(PracticeTestTemplate.category == category)

    total = int(db.execute(count_stmt).scalar_one())
    offset = (page - 1) * page_size
    stmt = stmt.order_by(PracticeTestTemplate.created_at.desc()).offset(offset).limit(page_size)
    items = list(db.execute(stmt).scalars().all())
    return items, total


def create_template(db: Session, payload: TemplateCreate, actor: User) -> PracticeTestTemplate:
    template = PracticeTestTemplate(
        title=payload.title.strip(),
        description=payload.description.strip() if payload.description else None,
        category=payload.category,
        difficulty=payload.difficulty,
        question_count=payload.question_count,
        pass_percentage=payload.pass_percentage.quantize(TWO_DP, rounding=ROUND_HALF_UP),
        time_limit_minutes=payload.time_limit_minutes,
        is_active=True,
        created_by_user_id=actor.id,
    )
    db.add(template)
    db.commit()
    db.refresh(template)
    return template


def update_template(db: Session, template_id: UUID, payload: TemplateUpdate) -> PracticeTestTemplate:
    template = db.execute(
        select(PracticeTestTemplate).where(PracticeTestTemplate.id == template_id)
    ).scalar_one_or_none()
    if template is None:
        raise AppError(
            code="TEMPLATE_NOT_FOUND",
            message="Practice test template was not found.",
            status_code=status.HTTP_404_NOT_FOUND,
        )

    for field_name in (
        "title",
        "description",
        "category",
        "difficulty",
        "question_count",
        "pass_percentage",
        "time_limit_minutes",
        "is_active",
    ):
        if field_name in payload.model_fields_set:
            value = getattr(payload, field_name)
            if field_name == "pass_percentage" and value is not None:
                value = value.quantize(TWO_DP, rounding=ROUND_HALF_UP)
            setattr(template, field_name, value)

    db.commit()
    db.refresh(template)
    return template


def start_attempt(db: Session, payload: AttemptStartRequest, user: User) -> PracticeTestAttempt:
    template: Optional[PracticeTestTemplate] = None
    if payload.template_id is not None:
        template = db.execute(
            select(PracticeTestTemplate).where(
                PracticeTestTemplate.id == payload.template_id,
                PracticeTestTemplate.is_active.is_(True),
            )
        ).scalar_one_or_none()
        if template is None:
            raise AppError(
                code="TEMPLATE_NOT_FOUND",
                message="Selected practice test template was not found or is inactive.",
                status_code=status.HTTP_404_NOT_FOUND,
            )

    category_filter = template.category if template else payload.category
    difficulty_filter = template.difficulty if template else payload.difficulty
    question_count = template.question_count if template else (payload.question_count or 10)
    pass_pct = (
        template.pass_percentage
        if template
        else (payload.pass_percentage or Decimal("60.00")).quantize(TWO_DP, rounding=ROUND_HALF_UP)
    )
    time_limit = template.time_limit_minutes if template else payload.time_limit_minutes
    title = (
        template.title
        if template
        else (
            payload.title.strip()
            if payload.title
            else f"Practice Test — {category_filter.value.replace('_', ' ').title() if category_filter else 'Mixed Topics'}"
        )
    )

    q_stmt = (
        select(PracticeQuestion)
        .options(selectinload(PracticeQuestion.options))
        .where(PracticeQuestion.is_active.is_(True))
    )
    if category_filter is not None:
        q_stmt = q_stmt.where(PracticeQuestion.category == category_filter)
    if difficulty_filter is not None:
        q_stmt = q_stmt.where(PracticeQuestion.difficulty == difficulty_filter)

    eligible_questions = list(db.execute(q_stmt).scalars().all())
    if len(eligible_questions) < question_count:
        raise AppError(
            code="INSUFFICIENT_QUESTIONS",
            message=(
                f"Requested {question_count} questions, but only {len(eligible_questions)} "
                "active matching questions are available."
            ),
            status_code=status.HTTP_400_BAD_REQUEST,
            details={
                "requested_count": question_count,
                "available_count": len(eligible_questions),
            },
        )

    selected_questions = random.sample(eligible_questions, question_count)
    now = utc_now()
    expires_at = (now + timedelta(minutes=time_limit)) if time_limit else None

    attempt = PracticeTestAttempt(
        user_id=user.id,
        template_id=template.id if template else None,
        title_snapshot=title,
        category_filter=category_filter,
        difficulty_filter=difficulty_filter,
        status=AttemptStatus.IN_PROGRESS,
        total_questions=question_count,
        pass_percentage_snapshot=pass_pct,
        unanswered_count=question_count,
        time_limit_minutes=time_limit,
        started_at=now,
        expires_at=expires_at,
    )

    for order_idx, q in enumerate(selected_questions, start=1):
        correct_opt = next((opt for opt in q.options if opt.is_correct), None)
        if correct_opt is None:
            raise AppError(
                code="INVALID_QUESTION_BANK_STATE",
                message="A selected question is missing a correct answer option.",
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )
        options_snapshot = [
            {"option_label": opt.option_label, "option_text": opt.option_text}
            for opt in q.options
        ]
        attempt.answers.append(
            PracticeTestAttemptAnswer(
                question_id=q.id,
                question_order=order_idx,
                category_snapshot=q.category,
                difficulty_snapshot=q.difficulty,
                question_text_snapshot=q.question_text,
                image_url_snapshot=q.image_url,
                options_snapshot=options_snapshot,
                correct_option_label_snapshot=correct_opt.option_label,
                correct_option_text_snapshot=correct_opt.option_text,
                explanation_snapshot=q.explanation,
            )
        )

    db.add(attempt)
    db.commit()
    return _get_attempt_or_404(db, attempt.id)


def _get_attempt_or_404(db: Session, attempt_id: UUID) -> PracticeTestAttempt:
    stmt = (
        select(PracticeTestAttempt)
        .options(selectinload(PracticeTestAttempt.answers))
        .where(PracticeTestAttempt.id == attempt_id)
    )
    attempt = db.execute(stmt).scalar_one_or_none()
    if attempt is None:
        raise AppError(
            code="ATTEMPT_NOT_FOUND",
            message="Practice test attempt was not found.",
            status_code=status.HTTP_404_NOT_FOUND,
        )
    return attempt


def _assert_can_view_attempt(attempt: PracticeTestAttempt, user: User) -> None:
    if user.role == UserRole.ADMIN_OWNER:
        return
    if attempt.user_id != user.id:
        raise AppError(
            code="FORBIDDEN",
            message="You do not have permission to access this test attempt.",
            status_code=status.HTTP_403_FORBIDDEN,
        )


def serialize_attempt_detail(
    attempt: PracticeTestAttempt,
    incorrect_only: bool = False,
) -> AttemptDetailRead:
    is_submitted = attempt.status == AttemptStatus.SUBMITTED
    items: list[AttemptAnswerItemRead] = []

    for ans in attempt.answers:
        if incorrect_only and is_submitted and ans.is_correct is True:
            continue
        items.append(
            AttemptAnswerItemRead(
                question_order=ans.question_order,
                category=ans.category_snapshot,
                difficulty=ans.difficulty_snapshot,
                question_text=ans.question_text_snapshot,
                image_url=ans.image_url_snapshot,
                options=[
                    QuestionOptionPublic(
                        option_label=opt["option_label"],
                        option_text=opt["option_text"],
                    )
                    for opt in ans.options_snapshot
                ],
                selected_option_label=ans.selected_option_label,
                selected_option_text=ans.selected_option_text_snapshot if is_submitted else None,
                is_correct=ans.is_correct if is_submitted else None,
                correct_option_label=ans.correct_option_label_snapshot if is_submitted else None,
                correct_option_text=ans.correct_option_text_snapshot if is_submitted else None,
                explanation=ans.explanation_snapshot if is_submitted else None,
            )
        )

    return AttemptDetailRead(
        id=attempt.id,
        user_id=attempt.user_id,
        template_id=attempt.template_id,
        title_snapshot=attempt.title_snapshot,
        category_filter=attempt.category_filter,
        difficulty_filter=attempt.difficulty_filter,
        status=attempt.status,
        total_questions=attempt.total_questions,
        pass_percentage_snapshot=attempt.pass_percentage_snapshot,
        correct_count=attempt.correct_count,
        incorrect_count=attempt.incorrect_count,
        unanswered_count=attempt.unanswered_count,
        score_percentage=attempt.score_percentage,
        passed_internal_check=attempt.passed_internal_check,
        was_timed_out=attempt.was_timed_out,
        time_limit_minutes=attempt.time_limit_minutes,
        started_at=attempt.started_at,
        expires_at=attempt.expires_at,
        submitted_at=attempt.submitted_at,
        answers=items,
    )


def get_attempt_detail(
    db: Session,
    attempt_id: UUID,
    user: User,
    incorrect_only: bool = False,
) -> AttemptDetailRead:
    attempt = _get_attempt_or_404(db, attempt_id)
    _assert_can_view_attempt(attempt, user)
    return serialize_attempt_detail(attempt, incorrect_only=incorrect_only)


def list_attempts(
    db: Session,
    user: User,
    page: int = 1,
    page_size: int = 20,
    target_user_id: Optional[UUID] = None,
    status_filter: Optional[AttemptStatus] = None,
) -> Tuple[list[PracticeTestAttempt], int]:
    stmt = select(PracticeTestAttempt)
    count_stmt = select(func.count(PracticeTestAttempt.id))

    effective_user_id = user.id
    if target_user_id is not None:
        if user.role != UserRole.ADMIN_OWNER and target_user_id != user.id:
            raise AppError(
                code="FORBIDDEN",
                message="You can only view your own practice test history.",
                status_code=status.HTTP_403_FORBIDDEN,
            )
        effective_user_id = target_user_id

    stmt = stmt.where(PracticeTestAttempt.user_id == effective_user_id)
    count_stmt = count_stmt.where(PracticeTestAttempt.user_id == effective_user_id)

    if status_filter is not None:
        stmt = stmt.where(PracticeTestAttempt.status == status_filter)
        count_stmt = count_stmt.where(PracticeTestAttempt.status == status_filter)

    total = int(db.execute(count_stmt).scalar_one())
    offset = (page - 1) * page_size
    stmt = stmt.order_by(PracticeTestAttempt.started_at.desc()).offset(offset).limit(page_size)
    items = list(db.execute(stmt).scalars().all())
    return items, total


def submit_attempt(
    db: Session,
    attempt_id: UUID,
    payload: AttemptSubmitRequest,
    user: User,
) -> AttemptDetailRead:
    attempt = _get_attempt_or_404(db, attempt_id)
    if attempt.user_id != user.id:
        raise AppError(
            code="FORBIDDEN",
            message="Only the learner who started this attempt can submit answers.",
            status_code=status.HTTP_403_FORBIDDEN,
        )
    if attempt.status == AttemptStatus.SUBMITTED:
        raise AppError(
            code="ATTEMPT_ALREADY_SUBMITTED",
            message="This practice test attempt has already been submitted.",
            status_code=status.HTTP_409_CONFLICT,
        )

    answers_by_order = {ans.question_order: ans for ans in attempt.answers}
    submitted_map: dict[int, Optional[str]] = {}
    for item in payload.answers:
        if item.question_order not in answers_by_order:
            raise AppError(
                code="INVALID_QUESTION_ORDER",
                message=f"Question order {item.question_order} does not belong to this attempt.",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        submitted_map[item.question_order] = item.selected_option_label

    correct_count = 0
    incorrect_count = 0
    unanswered_count = 0

    for order_num, ans in answers_by_order.items():
        chosen_label = submitted_map.get(order_num)
        valid_options = {opt["option_label"]: opt["option_text"] for opt in ans.options_snapshot}

        if chosen_label is None:
            ans.selected_option_label = None
            ans.selected_option_text_snapshot = None
            ans.is_correct = False
            unanswered_count += 1
            continue

        if chosen_label not in valid_options:
            raise AppError(
                code="INVALID_OPTION_LABEL",
                message=(
                    f"Option '{chosen_label}' is not valid for question {order_num}."
                ),
                status_code=status.HTTP_400_BAD_REQUEST,
            )

        ans.selected_option_label = chosen_label
        ans.selected_option_text_snapshot = valid_options[chosen_label]
        if chosen_label == ans.correct_option_label_snapshot:
            ans.is_correct = True
            correct_count += 1
        else:
            ans.is_correct = False
            incorrect_count += 1

    now = utc_now()
    score_pct = _to_percent(correct_count, attempt.total_questions)
    attempt.correct_count = correct_count
    attempt.incorrect_count = incorrect_count
    attempt.unanswered_count = unanswered_count
    attempt.score_percentage = score_pct
    attempt.passed_internal_check = score_pct >= attempt.pass_percentage_snapshot
    attempt.was_timed_out = (
        attempt.expires_at is not None and now > ensure_utc(attempt.expires_at)
    )
    attempt.status = AttemptStatus.SUBMITTED
    attempt.submitted_at = now

    db.commit()
    return serialize_attempt_detail(_get_attempt_or_404(db, attempt.id))


def get_learner_readiness(
    db: Session,
    user: User,
    target_user_id: Optional[UUID] = None,
) -> LearnerReadinessRead:
    effective_user_id = user.id
    if target_user_id is not None:
        if user.role != UserRole.ADMIN_OWNER and target_user_id != user.id:
            raise AppError(
                code="FORBIDDEN",
                message="You can only view your own readiness summary.",
                status_code=status.HTTP_403_FORBIDDEN,
            )
        effective_user_id = target_user_id

    attempts = list(
        db.execute(
            select(PracticeTestAttempt)
            .options(selectinload(PracticeTestAttempt.answers))
            .where(
                PracticeTestAttempt.user_id == effective_user_id,
                PracticeTestAttempt.status == AttemptStatus.SUBMITTED,
            )
            .order_by(PracticeTestAttempt.submitted_at.desc())
        )
        .scalars()
        .all()
    )

    if not attempts:
        return LearnerReadinessRead(
            user_id=effective_user_id,
            total_submitted_attempts=0,
            passed_attempts=0,
            failed_attempts=0,
            average_score_percentage=None,
            best_score_percentage=None,
            readiness_level="not_started",
            weak_categories=[],
            category_breakdown=[],
        )

    scores = [a.score_percentage for a in attempts if a.score_percentage is not None]
    avg_score = (sum(scores, Decimal("0.00")) / Decimal(len(scores))).quantize(
        TWO_DP, rounding=ROUND_HALF_UP
    )
    best_score = max(scores)
    passed_count = sum(1 for a in attempts if a.passed_internal_check is True)
    failed_count = len(attempts) - passed_count

    category_stats: dict[QuestionCategory, dict[str, int]] = {}
    for attempt in attempts:
        for ans in attempt.answers:
            bucket = category_stats.setdefault(
                ans.category_snapshot,
                {"total": 0, "correct": 0, "incorrect": 0, "unanswered": 0},
            )
            bucket["total"] += 1
            if ans.selected_option_label is None:
                bucket["unanswered"] += 1
            elif ans.is_correct is True:
                bucket["correct"] += 1
            else:
                bucket["incorrect"] += 1

    breakdown: list[CategoryPerformanceRead] = []
    weak_categories: list[QuestionCategory] = []
    for cat, counts in sorted(category_stats.items(), key=lambda item: item[0].value):
        acc = _to_percent(counts["correct"], counts["total"])
        is_weak = acc < WEAK_AREA_THRESHOLD
        if is_weak:
            weak_categories.append(cat)
        breakdown.append(
            CategoryPerformanceRead(
                category=cat,
                total_answered=counts["total"],
                correct_count=counts["correct"],
                incorrect_count=counts["incorrect"],
                unanswered_count=counts["unanswered"],
                accuracy_percentage=acc,
                is_weak_area=is_weak,
            )
        )

    if avg_score >= Decimal("85.00") and not weak_categories:
        readiness_level = "strong_readiness"
    elif avg_score >= Decimal("70.00"):
        readiness_level = "ready_for_mock"
    elif avg_score >= Decimal("50.00"):
        readiness_level = "developing"
    else:
        readiness_level = "needs_practice"

    return LearnerReadinessRead(
        user_id=effective_user_id,
        total_submitted_attempts=len(attempts),
        passed_attempts=passed_count,
        failed_attempts=failed_count,
        average_score_percentage=avg_score,
        best_score_percentage=best_score,
        readiness_level=readiness_level,
        weak_categories=weak_categories,
        category_breakdown=breakdown,
    )