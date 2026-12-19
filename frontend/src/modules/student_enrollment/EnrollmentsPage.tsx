import {useCallback, useEffect, useState} from 'react';
import {Link} from 'react-router-dom';
import {RefreshCw, Search} from 'lucide-react';
import {
  Button,
  Card,
  DataTable,
  ErrorState,
  Input,
  PageHeader,
  Select,
  StatusIndicator,
} from '../../components/ui';
import type {NormalizedApiError} from '../../types/api';
import {
  ENROLLMENT_STATUS_META,
  ENROLLMENT_STATUS_OPTIONS,
  PAYMENT_METHOD_LABEL,
  formatDateOnly,
  formatInr,
} from './labels';
import {studentEnrollmentService} from './service';
import type {Enrollment, EnrollmentStatus} from './types';

export function EnrollmentsPage() {
  const [items, setItems] = useState<Enrollment[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const pageSize = 10;
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<EnrollmentStatus | ''>('');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await studentEnrollmentService.listEnrollments({
        page,
        page_size: pageSize,
        search: searchTerm,
        status: statusFilter,
      });
      setItems(res.items);
      setTotal(res.total);
    } catch (err) {
      setError((err as NormalizedApiError).message || 'Could not load enrollments.');
    } finally {
      setIsLoading(false);
    }
  }, [page, pageSize, searchTerm, statusFilter]);

  useEffect(() => {
    void fetchData();
  }, [fetchData]);

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  const columns = [
    {
      key: 'enrollment',
      header: 'Enrollment',
      render: (row: Enrollment) => (
        <div>
          <p className="font-mono text-xs font-semibold text-[#48235C]">{row.enrollment_code}</p>
          <p className="text-xs text-[#6E5780]">Start: {formatDateOnly(row.start_date)}</p>
        </div>
      ),
    },
    {
      key: 'learner',
      header: 'Learner',
      render: (row: Enrollment) => (
        <div>
          <Link
            to={`/office-staff/learners/${row.learner_id}`}
            className="font-medium text-[#48235C] hover:text-[#6E3481] hover:underline"
          >
            {row.learner_name}
          </Link>
          <p className="font-mono text-xs text-[#6E5780]">{row.learner_code}</p>
        </div>
      ),
    },
    {
      key: 'course',
      header: 'Course & Credits',
      render: (row: Enrollment) => (
        <div className="text-xs space-y-0.5">
          <p className="font-medium text-[#2A1438]">{row.course_name}</p>
          <p className="text-[#6E5780]">
            {row.allocated_lesson_credits} credits ({row.credit_allocation_ref || '—'})
          </p>
        </div>
      ),
    },
    {
      key: 'fee',
      header: 'Fee / Finance Handoff',
      render: (row: Enrollment) => (
        <div className="text-xs space-y-0.5">
          <p className="font-semibold text-[#2A1438] tabular-nums">
            {formatInr(row.course_fee_snapshot_inr)}
            {Number(row.govt_fee_estimate_inr) > 0 && ` + Govt ${formatInr(row.govt_fee_estimate_inr)}`}
          </p>
          <p className="text-[#6E5780]">
            Init: {formatInr(row.initial_payment_amount_inr)} (
            {row.initial_payment_method ? PAYMENT_METHOD_LABEL[row.initial_payment_method] : '—'})
          </p>
          <p className="font-mono text-[11px] text-[#6E5780]">
            {row.finance_invoice_ref || row.finance_sync_status}
          </p>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row: Enrollment) => {
        const meta = ENROLLMENT_STATUS_META[row.status];
        return <StatusIndicator label={meta.label} tone={meta.tone} />;
      },
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        meta="Course Enrollments · /api/v1/enrollments"
        title="Enrollments"
        description="Track course assignments, fee snapshots, initial payment handoffs to Finance, and lesson credit allocation references."
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={() => void fetchData()}
            leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
          >
            Refresh
          </Button>
        }
      />

      <Card padding="none" className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-[#EFE7F5] p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="w-full sm:max-w-xs">
            <Input
              placeholder="Search code, learner, course..."
              value={searchTerm}
              onChange={(e) => {
                setPage(1);
                setSearchTerm(e.target.value);
              }}
              leftAdornment={<Search className="h-4 w-4" />}
            />
          </div>
          <div className="w-full sm:w-44">
            <Select
              aria-label="Filter by status"
              value={statusFilter}
              options={[{label: 'All statuses', value: ''}, ...ENROLLMENT_STATUS_OPTIONS]}
              onChange={(e) => {
                setPage(1);
                setStatusFilter(e.target.value as EnrollmentStatus | '');
              }}
            />
          </div>
        </div>

        {error ? (
          <div className="p-6">
            <ErrorState message={error} onRetry={() => void fetchData()} />
          </div>
        ) : (
          <DataTable
            columns={columns}
            data={items}
            rowKey={(row) => row.id}
            isLoading={isLoading}
            emptyTitle="No enrollments found"
            emptyDescription="Convert an enquiry or open a learner profile to enroll them into a course."
          />
        )}

        <div className="flex items-center justify-between border-t border-[#EFE7F5] bg-[#FAF7FC] px-4 py-3 text-xs text-[#5F4770]">
          <span className="tabular-nums">
            Showing {items.length} of {total} enrollments
          </span>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1 || isLoading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Previous
            </Button>
            <span className="font-mono tabular-nums px-1">
              {page} / {totalPages}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= totalPages || isLoading}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              Next
            </Button>
          </div>
        </div>
      </Card>
    </div>
  );
}
