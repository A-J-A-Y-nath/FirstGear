import {useCallback, useEffect, useState} from 'react';
import {
  AlertCircle,
  Award,
  BookOpen,
  ClipboardCheck,
  History,
  Play,
  Target,
  TrendingUp,
} from 'lucide-react';
import {useAuth} from '../../auth/useAuth';
import {
  Button,
  DataTable,
  EmptyState,
  ErrorState,
  Input,
  LoadingState,
  PageHeader,
  Select,
  StatCard,
  StatusIndicator,
  SummaryCard,
  type TableColumn,
} from '../../components/ui';
import type {NormalizedApiError} from '../../types/api';
import {UserRole} from '../../types/auth';
import {formatUtcDateTime} from '../../utils/format';
import {AttemptRunnerView} from './practiceTests/AttemptRunnerView';
import {practiceTestsService} from './practiceTests/practiceTestsService';
import {QuestionBankPanel} from './practiceTests/QuestionBankPanel';
import {
  CATEGORY_LABELS,
  CATEGORY_OPTIONS,
  DIFFICULTY_LABELS,
  DIFFICULTY_OPTIONS,
  READINESS_LABELS,
  type AttemptDetail,
  type AttemptSummary,
  type LearnerReadiness,
  type PracticeTestTemplate,
  type QuestionCategory,
  type QuestionDifficulty,
} from './practiceTests/types';

type ActiveTab = 'practice' | 'history' | 'bank';

export function PracticeTestsPage() {
  const {user} = useAuth();
  const canTakeTests =
    user?.role === UserRole.LEARNER_PARENT || user?.role === UserRole.ADMIN_OWNER;
  const canManageBank =
    user?.role === UserRole.ADMIN_OWNER || user?.role === UserRole.OFFICE_STAFF;

  const [activeTab, setActiveTab] = useState<ActiveTab>(canTakeTests ? 'practice' : 'bank');
  const [activeAttempt, setActiveAttempt] = useState<AttemptDetail | null>(null);

  // Learner practice + readiness state
  const [readiness, setReadiness] = useState<LearnerReadiness | null>(null);
  const [templates, setTemplates] = useState<PracticeTestTemplate[]>([]);
  const [loadingPractice, setLoadingPractice] = useState(canTakeTests);
  const [practiceError, setPracticeError] = useState<string | null>(null);
  const [startingTest, setStartingTest] = useState(false);

  // Custom quick practice form
  const [customCategory, setCustomCategory] = useState<QuestionCategory | ''>('');
  const [customDifficulty, setCustomDifficulty] = useState<QuestionDifficulty | ''>('');
  const [customCount, setCustomCount] = useState('5');
  const [customError, setCustomError] = useState<string | null>(null);

  // History state
  const [attempts, setAttempts] = useState<AttemptSummary[]>([]);
  const [attemptsTotal, setAttemptsTotal] = useState(0);
  const [attemptsPage, setAttemptsPage] = useState(1);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);

  const loadPracticeOverview = useCallback(async () => {
    if (!canTakeTests) return;
    setLoadingPractice(true);
    setPracticeError(null);
    try {
      const [rd, tmplRes] = await Promise.all([
        practiceTestsService.getReadiness(),
        practiceTestsService.listTemplates({page: 1, page_size: 20}),
      ]);
      setReadiness(rd);
      setTemplates(tmplRes.items);
    } catch (err) {
      setPracticeError((err as NormalizedApiError)?.message ?? 'Unable to load practice tests.');
    } finally {
      setLoadingPractice(false);
    }
  }, [canTakeTests]);

  const loadHistory = useCallback(async () => {
    if (!canTakeTests) return;
    setLoadingHistory(true);
    setHistoryError(null);
    try {
      const res = await practiceTestsService.listAttempts({
        page: attemptsPage,
        page_size: 10,
      });
      setAttempts(res.items);
      setAttemptsTotal(res.total);
    } catch (err) {
      setHistoryError((err as NormalizedApiError)?.message ?? 'Unable to load test history.');
    } finally {
      setLoadingHistory(false);
    }
  }, [canTakeTests, attemptsPage]);

  useEffect(() => {
    if (canTakeTests) void loadPracticeOverview();
  }, [canTakeTests, loadPracticeOverview]);

  useEffect(() => {
    if (canTakeTests && activeTab === 'history') void loadHistory();
  }, [canTakeTests, activeTab, loadHistory]);

  const handleStartFromTemplate = async (templateId: string) => {
    setStartingTest(true);
    setCustomError(null);
    setPracticeError(null);
    try {
      const attempt = await practiceTestsService.startAttempt({template_id: templateId});
      setActiveAttempt(attempt);
    } catch (err) {
      setPracticeError((err as NormalizedApiError)?.message ?? 'Could not start practice test.');
    } finally {
      setStartingTest(false);
    }
  };

  const handleStartCustomTest = async () => {
    setCustomError(null);
    const count = Number(customCount);
    if (!Number.isInteger(count) || count < 1 || count > 100) {
      setCustomError('Enter a question count between 1 and 100.');
      return;
    }
    setStartingTest(true);
    try {
      const attempt = await practiceTestsService.startAttempt({
        category: customCategory || null,
        difficulty: customDifficulty || null,
        question_count: count,
      });
      setActiveAttempt(attempt);
    } catch (err) {
      setCustomError((err as NormalizedApiError)?.message ?? 'Unable to start custom practice test.');
    } finally {
      setStartingTest(false);
    }
  };

  const handleOpenAttempt = async (attemptId: string) => {
    setHistoryError(null);
    try {
      const detail = await practiceTestsService.getAttempt(attemptId);
      setActiveAttempt(detail);
    } catch (err) {
      setHistoryError((err as NormalizedApiError)?.message ?? 'Unable to open attempt.');
    }
  };

  const historyColumns: TableColumn<AttemptSummary>[] = [
    {
      key: 'title',
      header: 'Test',
      render: (row) => (
        <div>
          <p className="font-medium text-[#2A1438]">{row.title_snapshot}</p>
          <p className="text-xs text-[#7E668F]">Started {formatUtcDateTime(row.started_at)}</p>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => (
        <StatusIndicator
          label={row.status === 'submitted' ? 'Submitted' : 'In progress'}
          tone={row.status === 'submitted' ? 'success' : 'info'}
        />
      ),
    },
    {
      key: 'score',
      header: 'Score',
      align: 'right',
      render: (row) =>
        row.status === 'submitted' ? (
          <span className="font-mono text-xs font-semibold text-[#2A1438] tabular-nums">
            {row.score_percentage}% ({row.correct_count}/{row.total_questions})
          </span>
        ) : (
          <span className="text-xs text-[#7E668F]">—</span>
        ),
    },
    {
      key: 'result',
      header: 'Internal check',
      render: (row) =>
        row.status === 'submitted' ? (
          <StatusIndicator
            label={row.passed_internal_check ? 'Passed' : 'Needs practice'}
            tone={row.passed_internal_check ? 'success' : 'warning'}
          />
        ) : (
          <span className="text-xs text-[#7E668F]">Pending</span>
        ),
    },
    {
      key: 'action',
      header: 'Action',
      align: 'right',
      render: (row) => (
        <Button
          size="sm"
          variant={row.status === 'in_progress' ? 'primary' : 'outline'}
          onClick={() => void handleOpenAttempt(row.id)}
        >
          {row.status === 'in_progress' ? 'Resume' : 'Review'}
        </Button>
      ),
    },
  ];

  if (activeAttempt) {
    return (
      <div className="space-y-6">
        <PageHeader
          meta="Developer 4 · Online Practice Tests"
          title={activeAttempt.status === 'submitted' ? 'Test Review' : 'Active Practice Test'}
          description="Internal training readiness assessment — not an official RTO certification."
        />
        <AttemptRunnerView
          attempt={activeAttempt}
          onBack={() => {
            setActiveAttempt(null);
            void loadPracticeOverview();
            if (activeTab === 'history') void loadHistory();
          }}
          onSubmitted={(updated) => {
            setActiveAttempt(updated);
            void loadPracticeOverview();
          }}
          onRefreshAttempt={async (incorrectOnly) => {
            const refreshed = await practiceTestsService.getAttempt(activeAttempt.id, incorrectOnly);
            setActiveAttempt(refreshed);
          }}
        />
      </div>
    );
  }

  const historyTotalPages = Math.max(1, Math.ceil(attemptsTotal / 10));

  return (
    <div className="space-y-6">
      <PageHeader
        meta="Developer 4 · Online Practice Tests"
        title="Practice Tests & Readiness"
        description="Prepare with configurable road signs, traffic rules, safety, and vehicle knowledge quizzes."
      />

      {/* Role-aware Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[#E8DDF0] pb-3">
        {canTakeTests && (
          <>
            <Button
              size="sm"
              variant={activeTab === 'practice' ? 'primary' : 'ghost'}
              leftIcon={<ClipboardCheck className="h-4 w-4" />}
              onClick={() => setActiveTab('practice')}
            >
              Practice & Readiness
            </Button>
            <Button
              size="sm"
              variant={activeTab === 'history' ? 'primary' : 'ghost'}
              leftIcon={<History className="h-4 w-4" />}
              onClick={() => setActiveTab('history')}
            >
              Test History
            </Button>
          </>
        )}
        {canManageBank && (
          <Button
            size="sm"
            variant={activeTab === 'bank' ? 'primary' : 'ghost'}
            leftIcon={<BookOpen className="h-4 w-4" />}
            onClick={() => setActiveTab('bank')}
          >
            Question Bank & Templates
          </Button>
        )}
      </div>

      {activeTab === 'practice' && canTakeTests && (
        <div className="space-y-6">
          {practiceError && (
            <ErrorState message={practiceError} onRetry={() => void loadPracticeOverview()} />
          )}

          {loadingPractice ? (
            <LoadingState label="Loading practice tests and readiness..." />
          ) : (
            <>
              <div className="flex items-start gap-2.5 rounded-xl border border-[#E8DDF0] bg-[#F6ECFA] px-4 py-3 text-xs leading-relaxed text-[#48235C]">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#6E3481]" />
                <span>
                  {readiness?.readiness_disclaimer ??
                    'Internal training readiness indicator only. Practice test results are not an official RTO certification or licence guarantee.'}
                </span>
              </div>

              <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <StatCard
                  label="Submitted Tests"
                  value={readiness?.total_submitted_attempts ?? 0}
                  detail={`${readiness?.passed_attempts ?? 0} passed · ${readiness?.failed_attempts ?? 0} needs practice`}
                  icon={<ClipboardCheck className="h-4 w-4" />}
                />
                <StatCard
                  label="Average Score"
                  value={
                    readiness?.average_score_percentage
                      ? `${readiness.average_score_percentage}%`
                      : '—'
                  }
                  detail="Across submitted attempts"
                  icon={<TrendingUp className="h-4 w-4" />}
                />
                <StatCard
                  label="Best Score"
                  value={
                    readiness?.best_score_percentage
                      ? `${readiness.best_score_percentage}%`
                      : '—'
                  }
                  detail="Highest recorded score"
                  icon={<Award className="h-4 w-4" />}
                />
                <StatCard
                  label="Internal Readiness"
                  value={READINESS_LABELS[readiness?.readiness_level ?? 'not_started'] ?? 'Not Started'}
                  detail="Training indicator only"
                  icon={<Target className="h-4 w-4" />}
                />
              </section>

              <div className="grid gap-6 lg:grid-cols-3">
                <SummaryCard
                  title="Category Performance"
                  subtitle="Topics below 70% are highlighted for extra practice"
                  className="lg:col-span-2"
                >
                  {!readiness || readiness.category_breakdown.length === 0 ? (
                    <EmptyState
                      title="No test data yet"
                      description="Complete a practice test to see your accuracy across each driving theory category."
                    />
                  ) : (
                    <div className="space-y-4">
                      {readiness.category_breakdown.map((cat) => (
                        <div key={cat.category} className="space-y-1.5">
                          <div className="flex items-center justify-between text-sm">
                            <div className="flex items-center gap-2">
                              <span className="font-medium text-[#2A1438]">
                                {CATEGORY_LABELS[cat.category]}
                              </span>
                              {cat.is_weak_area && (
                                <StatusIndicator label="Weak area" tone="warning" />
                              )}
                            </div>
                            <span className="font-mono text-xs text-[#6E3481] tabular-nums">
                              {cat.accuracy_percentage}% ({cat.correct_count}/{cat.total_answered})
                            </span>
                          </div>
                          <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#EFE7F5]">
                            <div
                              className={`h-full rounded-full ${
                                cat.is_weak_area
                                  ? 'bg-[#D97706]'
                                  : 'bg-gradient-to-r from-[#6E3481] to-[#A569BD]'
                              }`}
                              style={{width: `${Math.min(100, Number(cat.accuracy_percentage))}%`}}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </SummaryCard>

                <SummaryCard
                  title="Quick Custom Test"
                  subtitle="Start immediately from active questions"
                >
                  <div className="space-y-3">
                    {customError && (
                      <p className="text-xs font-medium text-[#B91C1C]">{customError}</p>
                    )}
                    <Select
                      label="Category"
                      value={customCategory}
                      onChange={(e) => setCustomCategory(e.target.value as QuestionCategory | '')}
                      options={[{value: '', label: 'Mixed topics'}, ...CATEGORY_OPTIONS]}
                    />
                    <Select
                      label="Difficulty"
                      value={customDifficulty}
                      onChange={(e) => setCustomDifficulty(e.target.value as QuestionDifficulty | '')}
                      options={[{value: '', label: 'All levels'}, ...DIFFICULTY_OPTIONS]}
                    />
                    <Input
                      label="Number of questions"
                      type="number"
                      min={1}
                      max={100}
                      value={customCount}
                      onChange={(e) => setCustomCount(e.target.value)}
                    />
                    <Button
                      className="w-full"
                      leftIcon={<Play className="h-4 w-4" />}
                      isLoading={startingTest}
                      onClick={() => void handleStartCustomTest()}
                    >
                      Start practice test
                    </Button>
                  </div>
                </SummaryCard>
              </div>

              <SummaryCard
                title="Available Practice Test Templates"
                subtitle="Configured by FirstGear instructors & office staff"
              >
                {templates.length === 0 ? (
                  <EmptyState
                    title="No test templates configured yet"
                    description="You can still use Quick Custom Test above whenever questions are available in the question bank."
                  />
                ) : (
                  <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                    {templates.map((tmpl) => (
                      <div
                        key={tmpl.id}
                        className="flex flex-col justify-between rounded-xl border border-[#E8DDF0] bg-[#FAF7FC]/50 p-4 space-y-3"
                      >
                        <div>
                          <h3 className="text-sm font-semibold text-[#2A1438]">{tmpl.title}</h3>
                          {tmpl.description && (
                            <p className="mt-1 text-xs text-[#6E5780]">{tmpl.description}</p>
                          )}
                          <p className="mt-2 text-xs text-[#5F4770]">
                            {tmpl.category ? CATEGORY_LABELS[tmpl.category] : 'Mixed topics'} ·{' '}
                            {tmpl.difficulty ? DIFFICULTY_LABELS[tmpl.difficulty] : 'All levels'}
                          </p>
                          <p className="mt-1 text-xs text-[#7E668F] tabular-nums">
                            {tmpl.question_count} questions · Pass {tmpl.pass_percentage}%
                            {tmpl.time_limit_minutes ? ` · ${tmpl.time_limit_minutes} min` : ''}
                          </p>
                        </div>
                        <Button
                          size="sm"
                          variant="secondary"
                          leftIcon={<Play className="h-3.5 w-3.5" />}
                          isLoading={startingTest}
                          onClick={() => void handleStartFromTemplate(tmpl.id)}
                        >
                          Start template
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </SummaryCard>
            </>
          )}
        </div>
      )}

      {activeTab === 'history' && canTakeTests && (
        <div className="space-y-4">
          {historyError && <ErrorState message={historyError} onRetry={() => void loadHistory()} />}
          <SummaryCard title="Attempt History" subtitle={`${attemptsTotal} recorded attempts`}>
            <div className="-mx-5 -mb-5">
              <DataTable
                columns={historyColumns}
                data={attempts}
                rowKey={(r) => r.id}
                isLoading={loadingHistory}
                emptyTitle="No attempts yet"
                emptyDescription="Start a practice test to track your progress over time."
              />
            </div>
            {historyTotalPages > 1 && (
              <div className="mt-5 flex items-center justify-between border-t border-[#EFE7F5] pt-3 text-xs text-[#6E5780]">
                <span>
                  Page {attemptsPage} of {historyTotalPages}
                </span>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={attemptsPage <= 1}
                    onClick={() => setAttemptsPage((p) => Math.max(1, p - 1))}
                  >
                    Previous
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={attemptsPage >= historyTotalPages}
                    onClick={() => setAttemptsPage((p) => Math.min(historyTotalPages, p + 1))}
                  >
                    Next
                  </Button>
                </div>
              </div>
            )}
          </SummaryCard>
        </div>
      )}

      {activeTab === 'bank' && canManageBank && <QuestionBankPanel />}
    </div>
  );
}