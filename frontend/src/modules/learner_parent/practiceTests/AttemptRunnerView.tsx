import {useMemo, useState} from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Clock3,
  Send,
  XCircle,
} from 'lucide-react';
import {
  Button,
  Card,
  ConfirmDialog,
  ErrorState,
  StatusIndicator,
  SummaryCard,
} from '../../../components/ui';
import type {NormalizedApiError} from '../../../types/api';
import {formatUtcDateTime} from '../../../utils/format';
import {practiceTestsService} from './practiceTestsService';
import {
  CATEGORY_LABELS,
  DIFFICULTY_LABELS,
  type AttemptDetail,
} from './types';

interface AttemptRunnerViewProps {
  attempt: AttemptDetail;
  onBack: () => void;
  onSubmitted: (updated: AttemptDetail) => void;
  onRefreshAttempt: (incorrectOnly: boolean) => Promise<void>;
}

export function AttemptRunnerView({
  attempt,
  onBack,
  onSubmitted,
  onRefreshAttempt,
}: AttemptRunnerViewProps) {
  const isSubmitted = attempt.status === 'submitted';
  const [selections, setSelections] = useState<Record<number, string>>(() => {
    const initial: Record<number, string> = {};
    attempt.answers.forEach((a) => {
      if (a.selected_option_label) initial[a.question_order] = a.selected_option_label;
    });
    return initial;
  });
  const [incorrectOnly, setIncorrectOnly] = useState(false);
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isFiltering, setIsFiltering] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const answeredCount = useMemo(
    () => attempt.answers.filter((q) => Boolean(selections[q.question_order])).length,
    [attempt.answers, selections],
  );

  const handleSubmit = async () => {
    setErrorMessage(null);
    setIsSubmitting(true);
    try {
      const payload = attempt.answers.map((q) => ({
        question_order: q.question_order,
        selected_option_label: selections[q.question_order] ?? null,
      }));
      const updated = await practiceTestsService.submitAttempt(attempt.id, payload);
      setIsConfirmOpen(false);
      onSubmitted(updated);
    } catch (err) {
      setErrorMessage((err as NormalizedApiError)?.message ?? 'Unable to submit practice test.');
      setIsConfirmOpen(false);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleFilter = async (onlyIncorrect: boolean) => {
    setIncorrectOnly(onlyIncorrect);
    setIsFiltering(true);
    setErrorMessage(null);
    try {
      await onRefreshAttempt(onlyIncorrect);
    } catch (err) {
      setErrorMessage((err as NormalizedApiError)?.message ?? 'Unable to reload review items.');
    } finally {
      setIsFiltering(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button
          variant="outline"
          size="sm"
          leftIcon={<ArrowLeft className="h-4 w-4" />}
          onClick={onBack}
        >
          Back to practice tests
        </Button>

        {!isSubmitted ? (
          <div className="flex items-center gap-3">
            <span className="text-xs font-medium text-[#5F4770] tabular-nums">
              Answered {answeredCount} / {attempt.total_questions}
            </span>
            <Button
              size="sm"
              leftIcon={<Send className="h-3.5 w-3.5" />}
              onClick={() => setIsConfirmOpen(true)}
            >
              Submit test
            </Button>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant={incorrectOnly ? 'outline' : 'primary'}
              disabled={isFiltering}
              onClick={() => void handleToggleFilter(false)}
            >
              All questions
            </Button>
            <Button
              size="sm"
              variant={incorrectOnly ? 'primary' : 'outline'}
              disabled={isFiltering}
              onClick={() => void handleToggleFilter(true)}
            >
              Incorrect & unanswered
            </Button>
          </div>
        )}
      </div>

      {errorMessage && <ErrorState message={errorMessage} />}

      <SummaryCard
        title={attempt.title_snapshot}
        subtitle={
          isSubmitted
            ? `Submitted ${formatUtcDateTime(attempt.submitted_at)}`
            : attempt.expires_at
              ? `Started ${formatUtcDateTime(attempt.started_at)} · Suggested finish by ${formatUtcDateTime(attempt.expires_at)}`
              : `Started ${formatUtcDateTime(attempt.started_at)}`
        }
        action={
          isSubmitted ? (
            <StatusIndicator
              label={attempt.passed_internal_check ? 'Passed internal check' : 'Needs more practice'}
              tone={attempt.passed_internal_check ? 'success' : 'warning'}
            />
          ) : (
            <StatusIndicator label="In progress" tone="info" />
          )
        }
      >
        {isSubmitted ? (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-4">
              <div className="rounded-lg border border-[#E8DDF0] bg-[#FAF7FC] p-3.5">
                <p className="text-xs text-[#6E5780]">Score</p>
                <p className="mt-1 text-xl font-bold text-[#2A1438] tabular-nums">
                  {attempt.score_percentage ?? '0.00'}%
                </p>
                <p className="text-[11px] text-[#7E668F]">
                  Target: {attempt.pass_percentage_snapshot}%
                </p>
              </div>
              <div className="rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] p-3.5">
                <p className="text-xs text-[#166534]">Correct</p>
                <p className="mt-1 text-xl font-bold text-[#166534] tabular-nums">
                  {attempt.correct_count}
                </p>
              </div>
              <div className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] p-3.5">
                <p className="text-xs text-[#991B1B]">Incorrect</p>
                <p className="mt-1 text-xl font-bold text-[#991B1B] tabular-nums">
                  {attempt.incorrect_count}
                </p>
              </div>
              <div className="rounded-lg border border-[#E8DDF0] bg-[#FAF7FC] p-3.5">
                <p className="text-xs text-[#5F4770]">Unanswered</p>
                <p className="mt-1 text-xl font-bold text-[#2A1438] tabular-nums">
                  {attempt.unanswered_count}
                </p>
              </div>
            </div>
            <div className="flex items-start gap-2 rounded-lg border border-[#E8DDF0] bg-[#F6ECFA] px-3.5 py-2.5 text-xs text-[#48235C]">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#6E3481]" />
              <span>{attempt.readiness_disclaimer}</span>
            </div>
            {attempt.was_timed_out && (
              <div className="flex items-center gap-2 text-xs font-medium text-[#9A3412]">
                <Clock3 className="h-3.5 w-3.5" />
                <span>Submitted after the suggested time limit.</span>
              </div>
            )}
          </div>
        ) : (
          <p className="text-xs text-[#5F4770]">
            Select one option per question. Correct answers and explanations unlock immediately
            after submission.
          </p>
        )}
      </SummaryCard>

      {attempt.answers.length === 0 ? (
        <Card>
          <p className="py-6 text-center text-sm text-[#5F4770]">
            {incorrectOnly
              ? 'Great work — you answered every question correctly!'
              : 'No questions found for this attempt.'}
          </p>
        </Card>
      ) : (
        <div className="space-y-4">
          {attempt.answers.map((q) => {
            const chosen = isSubmitted ? q.selected_option_label : selections[q.question_order];
            return (
              <Card key={q.question_order} className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-[#6E3481]">
                    <span className="rounded-md bg-[#F6ECFA] px-2 py-0.5">
                      Q{q.question_order}
                    </span>
                    <span className="text-[#5F4770]">{CATEGORY_LABELS[q.category]}</span>
                    <span className="text-[#B8A2C9]">·</span>
                    <span className="text-[#7E668F]">{DIFFICULTY_LABELS[q.difficulty]}</span>
                  </div>
                  {isSubmitted && (
                    <StatusIndicator
                      label={
                        q.selected_option_label === null
                          ? 'Unanswered'
                          : q.is_correct
                            ? 'Correct'
                            : 'Incorrect'
                      }
                      tone={
                        q.selected_option_label === null
                          ? 'neutral'
                          : q.is_correct
                            ? 'success'
                            : 'error'
                      }
                    />
                  )}
                </div>

                <p className="text-sm font-medium leading-relaxed text-[#2A1438]">
                  {q.question_text}
                </p>

                {q.image_url && (
                  <img
                    src={q.image_url}
                    alt={`Question ${q.question_order} reference`}
                    className="max-h-52 rounded-lg border border-[#E8DDF0] object-contain bg-[#FAF7FC] p-2"
                  />
                )}

                <div className="grid gap-2 sm:grid-cols-2">
                  {q.options.map((opt) => {
                    const isSelected = chosen === opt.option_label;
                    const isCorrectOpt = isSubmitted && q.correct_option_label === opt.option_label;
                    const isWrongSelected = isSubmitted && isSelected && !q.is_correct;

                    let styleClass =
                      'border-[#E8DDF0] bg-white text-[#2A1438] hover:border-[#A569BD] hover:bg-[#FAF7FC]';
                    if (isCorrectOpt) {
                      styleClass = 'border-[#16A34A] bg-[#F0FDF4] text-[#14532D]';
                    } else if (isWrongSelected) {
                      styleClass = 'border-[#DC2626] bg-[#FEF2F2] text-[#7F1D1D]';
                    } else if (!isSubmitted && isSelected) {
                      styleClass = 'border-[#6E3481] bg-[#F6ECFA] text-[#2A1438]';
                    }

                    return (
                      <button
                        key={opt.option_label}
                        type="button"
                        disabled={isSubmitted}
                        onClick={() =>
                          setSelections((prev) => ({
                            ...prev,
                            [q.question_order]: opt.option_label,
                          }))
                        }
                        className={`flex items-start gap-2.5 rounded-lg border px-3.5 py-2.5 text-left text-sm transition-colors ${styleClass} ${
                          isSubmitted ? 'cursor-default' : 'cursor-pointer'
                        }`}
                      >
                        <span className="mt-0.5 font-mono text-xs font-semibold shrink-0">
                          {opt.option_label}.
                        </span>
                        <span className="flex-1">{opt.option_text}</span>
                        {isCorrectOpt && (
                          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#16A34A]" />
                        )}
                        {isWrongSelected && (
                          <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#DC2626]" />
                        )}
                      </button>
                    );
                  })}
                </div>

                {isSubmitted && q.explanation && (
                  <div className="rounded-lg border border-[#E8DDF0] bg-[#FAF7FC] px-3.5 py-2.5 text-xs leading-relaxed text-[#4C365C]">
                    <span className="font-semibold text-[#48235C]">Explanation: </span>
                    {q.explanation}
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}

      {!isSubmitted && (
        <div className="flex justify-end">
          <Button
            leftIcon={<Send className="h-4 w-4" />}
            onClick={() => setIsConfirmOpen(true)}
          >
            Submit test ({answeredCount}/{attempt.total_questions} answered)
          </Button>
        </div>
      )}

      <ConfirmDialog
        isOpen={isConfirmOpen}
        onClose={() => setIsConfirmOpen(false)}
        onConfirm={handleSubmit}
        isLoading={isSubmitting}
        title="Submit practice test?"
        description={
          answeredCount < attempt.total_questions
            ? `You have answered ${answeredCount} out of ${attempt.total_questions} questions. Unanswered questions will be marked as unanswered. Submit now?`
            : 'Once submitted, your score will be finalized and answers with explanations will be unlocked.'
        }
        confirmLabel="Submit answers"
      />
    </div>
  );
}