import {useCallback, useEffect, useState} from 'react';
import {Archive, Pencil, Plus, Search} from 'lucide-react';
import {
  Button,
  ConfirmDialog,
  DataTable,
  ErrorState,
  Input,
  Modal,
  Select,
  StatusIndicator,
  SummaryCard,
  type TableColumn,
} from '../../../components/ui';
import type {NormalizedApiError} from '../../../types/api';
import {practiceTestsService} from './practiceTestsService';
import {
  CATEGORY_LABELS,
  CATEGORY_OPTIONS,
  DIFFICULTY_LABELS,
  DIFFICULTY_OPTIONS,
  type PracticeQuestion,
  type PracticeTestTemplate,
  type QuestionCategory,
  type QuestionDifficulty,
  type QuestionOptionInput,
} from './types';

function emptyOptions(): QuestionOptionInput[] {
  return [
    {option_label: 'A', option_text: '', is_correct: true},
    {option_label: 'B', option_text: '', is_correct: false},
    {option_label: 'C', option_text: '', is_correct: false},
    {option_label: 'D', option_text: '', is_correct: false},
  ];
}

export function QuestionBankPanel() {
  const [questions, setQuestions] = useState<PracticeQuestion[]>([]);
  const [qTotal, setQTotal] = useState(0);
  const [qPage, setQPage] = useState(1);
  const [qLoading, setQLoading] = useState(true);
  const [qError, setQError] = useState<string | null>(null);
  const [filterCategory, setFilterCategory] = useState<QuestionCategory | ''>('');
  const [filterDifficulty, setFilterDifficulty] = useState<QuestionDifficulty | ''>('');
  const [filterActive, setFilterActive] = useState<'all' | 'active' | 'archived'>('active');
  const [searchTerm, setSearchTerm] = useState('');

  const [templates, setTemplates] = useState<PracticeTestTemplate[]>([]);
  const [tLoading, setTLoading] = useState(true);

  // Question modal state
  const [qModalOpen, setQModalOpen] = useState(false);
  const [editingQuestion, setEditingQuestion] = useState<PracticeQuestion | null>(null);
  const [qCategory, setQCategory] = useState<QuestionCategory>('road_signs');
  const [qDifficulty, setQDifficulty] = useState<QuestionDifficulty>('easy');
  const [qText, setQText] = useState('');
  const [qImageUrl, setQImageUrl] = useState('');
  const [qExplanation, setQExplanation] = useState('');
  const [qOptions, setQOptions] = useState<QuestionOptionInput[]>(emptyOptions());
  const [qFormError, setQFormError] = useState<string | null>(null);
  const [qSaving, setQSaving] = useState(false);

  // Archive confirm state
  const [archiveTarget, setArchiveTarget] = useState<PracticeQuestion | null>(null);
  const [archiving, setArchiving] = useState(false);

  // Template modal state
  const [tModalOpen, setTModalOpen] = useState(false);
  const [tTitle, setTTitle] = useState('');
  const [tDescription, setTDescription] = useState('');
  const [tCategory, setTCategory] = useState<QuestionCategory | ''>('');
  const [tDifficulty, setTDifficulty] = useState<QuestionDifficulty | ''>('');
  const [tCount, setTCount] = useState('10');
  const [tPassPct, setTPassPct] = useState('60.00');
  const [tTimeLimit, setTTimeLimit] = useState('15');
  const [tFormError, setTFormError] = useState<string | null>(null);
  const [tSaving, setTSaving] = useState(false);

  const loadQuestions = useCallback(async () => {
    setQLoading(true);
    setQError(null);
    try {
      const res = await practiceTestsService.listQuestions({
        page: qPage,
        page_size: 10,
        category: filterCategory,
        difficulty: filterDifficulty,
        is_active: filterActive === 'all' ? '' : filterActive === 'active',
        search: searchTerm,
      });
      setQuestions(res.items);
      setQTotal(res.total);
    } catch (err) {
      setQError((err as NormalizedApiError)?.message ?? 'Unable to load question bank.');
    } finally {
      setQLoading(false);
    }
  }, [qPage, filterCategory, filterDifficulty, filterActive, searchTerm]);

  const loadTemplates = useCallback(async () => {
    setTLoading(true);
    try {
      const res = await practiceTestsService.listTemplates({
        page: 1,
        page_size: 50,
        include_inactive: true,
      });
      setTemplates(res.items);
    } catch {
      // Errors surface in the main panel if needed
    } finally {
      setTLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadQuestions();
  }, [loadQuestions]);

  useEffect(() => {
    void loadTemplates();
  }, [loadTemplates]);

  const openCreateQuestion = () => {
    setEditingQuestion(null);
    setQCategory('road_signs');
    setQDifficulty('easy');
    setQText('');
    setQImageUrl('');
    setQExplanation('');
    setQOptions(emptyOptions());
    setQFormError(null);
    setQModalOpen(true);
  };

  const openEditQuestion = (q: PracticeQuestion) => {
    setEditingQuestion(q);
    setQCategory(q.category);
    setQDifficulty(q.difficulty);
    setQText(q.question_text);
    setQImageUrl(q.image_url ?? '');
    setQExplanation(q.explanation);
    setQOptions(
      q.options.map((opt) => ({
        option_label: opt.option_label,
        option_text: opt.option_text,
        is_correct: opt.is_correct,
      })),
    );
    setQFormError(null);
    setQModalOpen(true);
  };

  const handleSaveQuestion = async () => {
    setQFormError(null);
    const cleanedOptions = qOptions
      .map((o) => ({...o, option_label: o.option_label.trim().toUpperCase(), option_text: o.option_text.trim()}))
      .filter((o) => o.option_text.length > 0);

    if (qText.trim().length < 5) {
      setQFormError('Question text must be at least 5 characters.');
      return;
    }
    if (qExplanation.trim().length < 3) {
      setQFormError('Explanation must be at least 3 characters.');
      return;
    }
    if (cleanedOptions.length < 2) {
      setQFormError('Provide at least 2 non-empty answer options.');
      return;
    }
    if (cleanedOptions.filter((o) => o.is_correct).length !== 1) {
      setQFormError('Mark exactly one non-empty option as the correct answer.');
      return;
    }

    setQSaving(true);
    try {
      const payload = {
        category: qCategory,
        difficulty: qDifficulty,
        question_text: qText.trim(),
        image_url: qImageUrl.trim() || null,
        explanation: qExplanation.trim(),
        options: cleanedOptions,
      };
      if (editingQuestion) {
        await practiceTestsService.updateQuestion(editingQuestion.id, payload);
      } else {
        await practiceTestsService.createQuestion(payload);
      }
      setQModalOpen(false);
      await loadQuestions();
    } catch (err) {
      setQFormError((err as NormalizedApiError)?.message ?? 'Unable to save question.');
    } finally {
      setQSaving(false);
    }
  };

  const handleArchiveConfirm = async () => {
    if (!archiveTarget) return;
    setArchiving(true);
    try {
      await practiceTestsService.archiveQuestion(archiveTarget.id);
      setArchiveTarget(null);
      await loadQuestions();
    } catch (err) {
      setQError((err as NormalizedApiError)?.message ?? 'Unable to archive question.');
      setArchiveTarget(null);
    } finally {
      setArchiving(false);
    }
  };

  const handleCreateTemplate = async () => {
    setTFormError(null);
    const parsedCount = Number(tCount);
    if (tTitle.trim().length < 3) {
      setTFormError('Title must be at least 3 characters.');
      return;
    }
    if (!Number.isInteger(parsedCount) || parsedCount < 1 || parsedCount > 100) {
      setTFormError('Question count must be between 1 and 100.');
      return;
    }
    setTSaving(true);
    try {
      await practiceTestsService.createTemplate({
        title: tTitle.trim(),
        description: tDescription.trim() || null,
        category: tCategory || null,
        difficulty: tDifficulty || null,
        question_count: parsedCount,
        pass_percentage: tPassPct.trim() || '60.00',
        time_limit_minutes: tTimeLimit.trim() ? Number(tTimeLimit) : null,
      });
      setTModalOpen(false);
      setTTitle('');
      setTDescription('');
      await loadTemplates();
    } catch (err) {
      setTFormError((err as NormalizedApiError)?.message ?? 'Unable to create test template.');
    } finally {
      setTSaving(false);
    }
  };

  const handleToggleTemplate = async (tmpl: PracticeTestTemplate) => {
    try {
      await practiceTestsService.updateTemplate(tmpl.id, {is_active: !tmpl.is_active});
      await loadTemplates();
    } catch (err) {
      setQError((err as NormalizedApiError)?.message ?? 'Unable to update template.');
    }
  };

  const qColumns: TableColumn<PracticeQuestion>[] = [
    {
      key: 'question_text',
      header: 'Question',
      render: (row) => (
        <div className="max-w-md">
          <p className="font-medium text-[#2A1438] line-clamp-2">{row.question_text}</p>
          <p className="mt-0.5 text-xs text-[#7E668F]">
            Correct: {row.options.find((o) => o.is_correct)?.option_label ?? '—'} ·{' '}
            {row.options.length} options
          </p>
        </div>
      ),
    },
    {
      key: 'category',
      header: 'Category',
      render: (row) => <span className="text-xs text-[#5F4770]">{CATEGORY_LABELS[row.category]}</span>,
    },
    {
      key: 'difficulty',
      header: 'Difficulty',
      render: (row) => <span className="text-xs text-[#5F4770]">{DIFFICULTY_LABELS[row.difficulty]}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => (
        <StatusIndicator
          label={row.is_active ? 'Active' : 'Archived'}
          tone={row.is_active ? 'success' : 'neutral'}
        />
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (row) => (
        <div className="inline-flex items-center gap-1.5">
          <Button
            size="sm"
            variant="outline"
            leftIcon={<Pencil className="h-3.5 w-3.5" />}
            onClick={() => openEditQuestion(row)}
          >
            Edit
          </Button>
          {row.is_active && (
            <Button
              size="sm"
              variant="ghost"
              leftIcon={<Archive className="h-3.5 w-3.5" />}
              onClick={() => setArchiveTarget(row)}
            >
              Archive
            </Button>
          )}
        </div>
      ),
    },
  ];

  const tColumns: TableColumn<PracticeTestTemplate>[] = [
    {
      key: 'title',
      header: 'Template',
      render: (row) => (
        <div>
          <p className="font-medium text-[#2A1438]">{row.title}</p>
          {row.description && <p className="text-xs text-[#7E668F]">{row.description}</p>}
        </div>
      ),
    },
    {
      key: 'scope',
      header: 'Scope',
      render: (row) => (
        <span className="text-xs text-[#5F4770]">
          {row.category ? CATEGORY_LABELS[row.category] : 'Mixed topics'} ·{' '}
          {row.difficulty ? DIFFICULTY_LABELS[row.difficulty] : 'All levels'}
        </span>
      ),
    },
    {
      key: 'rules',
      header: 'Rules',
      render: (row) => (
        <span className="text-xs text-[#5F4770] tabular-nums">
          {row.question_count} Qs · Pass {row.pass_percentage}%
          {row.time_limit_minutes ? ` · ${row.time_limit_minutes}m` : ''}
        </span>
      ),
    },
    {
      key: 'is_active',
      header: 'Status',
      render: (row) => (
        <StatusIndicator
          label={row.is_active ? 'Active' : 'Inactive'}
          tone={row.is_active ? 'success' : 'neutral'}
        />
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (row) => (
        <Button size="sm" variant="outline" onClick={() => void handleToggleTemplate(row)}>
          {row.is_active ? 'Deactivate' : 'Activate'}
        </Button>
      ),
    },
  ];

  const totalPages = Math.max(1, Math.ceil(qTotal / 10));

  return (
    <div className="space-y-6">
      {qError && <ErrorState message={qError} onRetry={() => void loadQuestions()} />}

      <SummaryCard
        title="Question Bank"
        subtitle={`${qTotal} matching questions stored in PostgreSQL`}
        action={
          <Button
            size="sm"
            leftIcon={<Plus className="h-4 w-4" />}
            onClick={openCreateQuestion}
          >
            Add question
          </Button>
        }
      >
        <div className="mb-4 grid gap-3 sm:grid-cols-4">
          <Input
            placeholder="Search question text..."
            value={searchTerm}
            leftAdornment={<Search className="h-4 w-4" />}
            onChange={(e) => {
              setSearchTerm(e.target.value);
              setQPage(1);
            }}
          />
          <Select
            value={filterCategory}
            onChange={(e) => {
              setFilterCategory(e.target.value as QuestionCategory | '');
              setQPage(1);
            }}
            options={[{value: '', label: 'All categories'}, ...CATEGORY_OPTIONS]}
          />
          <Select
            value={filterDifficulty}
            onChange={(e) => {
              setFilterDifficulty(e.target.value as QuestionDifficulty | '');
              setQPage(1);
            }}
            options={[{value: '', label: 'All difficulties'}, ...DIFFICULTY_OPTIONS]}
          />
          <Select
            value={filterActive}
            onChange={(e) => {
              setFilterActive(e.target.value as 'all' | 'active' | 'archived');
              setQPage(1);
            }}
            options={[
              {value: 'active', label: 'Active only'},
              {value: 'archived', label: 'Archived only'},
              {value: 'all', label: 'All statuses'},
            ]}
          />
        </div>

        <div className="-mx-5 -mb-5">
          <DataTable
            columns={qColumns}
            data={questions}
            rowKey={(r) => r.id}
            isLoading={qLoading}
            emptyTitle="No questions yet"
            emptyDescription="Add driving theory questions across road signs, signals, rules, safety, and vehicle knowledge."
          />
        </div>

        {totalPages > 1 && (
          <div className="mt-5 flex items-center justify-between pt-3 border-t border-[#EFE7F5] text-xs text-[#6E5780]">
            <span>
              Page {qPage} of {totalPages}
            </span>
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="outline"
                disabled={qPage <= 1}
                onClick={() => setQPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={qPage >= totalPages}
                onClick={() => setQPage((p) => Math.min(totalPages, p + 1))}
              >
                Next
              </Button>
            </div>
          </div>
        )}
      </SummaryCard>

      <SummaryCard
        title="Practice Test Templates"
        subtitle="Reusable quiz configurations shown to learners"
        action={
          <Button
            size="sm"
            variant="secondary"
            leftIcon={<Plus className="h-4 w-4" />}
            onClick={() => {
              setTFormError(null);
              setTModalOpen(true);
            }}
          >
            New template
          </Button>
        }
      >
        <div className="-mx-5 -mb-5">
          <DataTable
            columns={tColumns}
            data={templates}
            rowKey={(r) => r.id}
            isLoading={tLoading}
            emptyTitle="No test templates yet"
            emptyDescription="Create a template so learners can start pre-configured mock tests with one click."
          />
        </div>
      </SummaryCard>

      {/* Create / Edit Question Modal */}
      <Modal
        isOpen={qModalOpen}
        onClose={() => setQModalOpen(false)}
        title={editingQuestion ? 'Edit Practice Question' : 'Add Practice Question'}
        description="Provide 2–6 options and mark exactly one correct answer."
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setQModalOpen(false)} disabled={qSaving}>
              Cancel
            </Button>
            <Button onClick={() => void handleSaveQuestion()} isLoading={qSaving}>
              {editingQuestion ? 'Save changes' : 'Create question'}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {qFormError && <p className="text-xs font-medium text-[#B91C1C]">{qFormError}</p>}
          <div className="grid gap-3 sm:grid-cols-2">
            <Select
              label="Category"
              value={qCategory}
              onChange={(e) => setQCategory(e.target.value as QuestionCategory)}
              options={CATEGORY_OPTIONS}
            />
            <Select
              label="Difficulty"
              value={qDifficulty}
              onChange={(e) => setQDifficulty(e.target.value as QuestionDifficulty)}
              options={DIFFICULTY_OPTIONS}
            />
          </div>
          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-[#3A1B4C]">Question prompt</label>
            <textarea
              rows={3}
              value={qText}
              onChange={(e) => setQText(e.target.value)}
              placeholder="e.g. What does a red octagonal road sign mean?"
              className="w-full rounded-lg border border-[#D8C7E5] px-3.5 py-2 text-sm text-[#2A1438] focus:border-[#6E3481] focus:outline-none focus:ring-2 focus:ring-[#6E3481]/15"
            />
          </div>
          <Input
            label="Image URL (optional)"
            placeholder="https://... or /assets/..."
            value={qImageUrl}
            onChange={(e) => setQImageUrl(e.target.value)}
            helperText="Only https://, http://, or relative / paths are allowed."
          />
          <div className="space-y-2">
            <p className="text-sm font-medium text-[#3A1B4C]">Answer options (select correct)</p>
            {qOptions.map((opt, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <input
                  type="radio"
                  name="correct_option"
                  checked={opt.is_correct}
                  onChange={() =>
                    setQOptions((prev) =>
                      prev.map((item, i) => ({...item, is_correct: i === idx})),
                    )
                  }
                  className="h-4 w-4 accent-[#6E3481] cursor-pointer"
                  aria-label={`Mark option ${opt.option_label} correct`}
                />
                <span className="w-6 font-mono text-xs font-semibold text-[#48235C]">
                  {opt.option_label}.
                </span>
                <Input
                  placeholder={`Option ${opt.option_label} text`}
                  value={opt.option_text}
                  onChange={(e) =>
                    setQOptions((prev) =>
                      prev.map((item, i) =>
                        i === idx ? {...item, option_text: e.target.value} : item,
                      ),
                    )
                  }
                />
              </div>
            ))}
          </div>
          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-[#3A1B4C]">Explanation</label>
            <textarea
              rows={2}
              value={qExplanation}
              onChange={(e) => setQExplanation(e.target.value)}
              placeholder="Explain why the correct answer is right (shown after test submission)."
              className="w-full rounded-lg border border-[#D8C7E5] px-3.5 py-2 text-sm text-[#2A1438] focus:border-[#6E3481] focus:outline-none focus:ring-2 focus:ring-[#6E3481]/15"
            />
          </div>
        </div>
      </Modal>

      {/* Create Template Modal */}
      <Modal
        isOpen={tModalOpen}
        onClose={() => setTModalOpen(false)}
        title="New Practice Test Template"
        description="Configure a reusable test blueprint for learners."
        footer={
          <>
            <Button variant="outline" onClick={() => setTModalOpen(false)} disabled={tSaving}>
              Cancel
            </Button>
            <Button onClick={() => void handleCreateTemplate()} isLoading={tSaving}>
              Create template
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {tFormError && <p className="text-xs font-medium text-[#B91C1C]">{tFormError}</p>}
          <Input
            label="Template title"
            placeholder="e.g. Road Signs Starter Quiz"
            value={tTitle}
            onChange={(e) => setTTitle(e.target.value)}
          />
          <Input
            label="Description (optional)"
            placeholder="Short summary for learners"
            value={tDescription}
            onChange={(e) => setTDescription(e.target.value)}
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <Select
              label="Category"
              value={tCategory}
              onChange={(e) => setTCategory(e.target.value as QuestionCategory | '')}
              options={[{value: '', label: 'Mixed topics'}, ...CATEGORY_OPTIONS]}
            />
            <Select
              label="Difficulty"
              value={tDifficulty}
              onChange={(e) => setTDifficulty(e.target.value as QuestionDifficulty | '')}
              options={[{value: '', label: 'All difficulties'}, ...DIFFICULTY_OPTIONS]}
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <Input
              label="Questions"
              type="number"
              min={1}
              max={100}
              value={tCount}
              onChange={(e) => setTCount(e.target.value)}
            />
            <Input
              label="Pass %"
              type="number"
              min={0}
              max={100}
              step="0.01"
              value={tPassPct}
              onChange={(e) => setTPassPct(e.target.value)}
            />
            <Input
              label="Minutes (optional)"
              type="number"
              min={1}
              max={180}
              value={tTimeLimit}
              onChange={(e) => setTTimeLimit(e.target.value)}
            />
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(archiveTarget)}
        onClose={() => setArchiveTarget(null)}
        onConfirm={handleArchiveConfirm}
        isLoading={archiving}
        isDanger
        title="Archive this question?"
        description="Archived questions are removed from new practice tests, while past attempt records remain unchanged."
        confirmLabel="Archive question"
      />
    </div>
  );
}