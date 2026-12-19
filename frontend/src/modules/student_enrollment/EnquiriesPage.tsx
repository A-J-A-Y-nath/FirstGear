import {useCallback, useEffect, useState, type FormEvent} from 'react';
import {Link} from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Plus,
  RefreshCw,
  Search,
} from 'lucide-react';
import {
  Button,
  Card,
  DataTable,
  ErrorState,
  Input,
  Modal,
  PageHeader,
  Select,
  StatCard,
  StatusIndicator,
} from '../../components/ui';
import type {NormalizedApiError} from '../../types/api';
import {formatUtcDateTime} from '../../utils/format';
import {
  ENQUIRY_SOURCE_OPTIONS,
  ENQUIRY_STATUS_META,
  ENQUIRY_STATUS_OPTIONS,
  LICENCE_LABEL,
  LICENCE_STATUS_OPTIONS,
  SOURCE_LABEL,
  VEHICLE_CATEGORY_OPTIONS,
  VEHICLE_LABEL,
} from './labels';
import {studentEnrollmentService} from './service';
import type {
  Course,
  EnquirySource,
  EnquiryStats,
  EnquiryStatus,
  EnquirySummary,
  LicenceStatus,
  StaffOption,
  VehicleCategory,
} from './types';

export function EnquiriesPage() {
  const [enquiries, setEnquiries] = useState<EnquirySummary[]>([]);
  const [stats, setStats] = useState<EnquiryStats | null>(null);
  const [courses, setCourses] = useState<Course[]>([]);
  const [staffOptions, setStaffOptions] = useState<StaffOption[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const pageSize = 10;

  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<EnquiryStatus | ''>('');
  const [sourceFilter, setSourceFilter] = useState<EnquirySource | ''>('');
  const [vehicleFilter, setVehicleFilter] = useState<VehicleCategory | ''>('');
  const [overdueOnly, setOverdueOnly] = useState(false);

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Create modal
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [form, setForm] = useState({
    full_name: '',
    phone: '',
    email: '',
    source: 'call' as EnquirySource,
    interested_vehicle: 'car' as VehicleCategory,
    interested_course_id: '',
    learners_licence_status: 'none' as LicenceStatus,
    pickup_required: false,
    pickup_location: '',
    assigned_staff_id: '',
    next_follow_up_at: '',
    notes: '',
  });

  const loadLookups = useCallback(async () => {
    try {
      const [courseRes, staffRes] = await Promise.all([
        studentEnrollmentService.listCourses({page_size: 100}),
        studentEnrollmentService.getStaffOptions(),
      ]);
      setCourses(courseRes.items);
      setStaffOptions(staffRes.filter((s) => s.role !== 'instructor'));
    } catch {
      // Non-blocking lookup failure
    }
  }, []);

  const fetchData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [listRes, summaryRes] = await Promise.all([
        studentEnrollmentService.listEnquiries({
          page,
          page_size: pageSize,
          search: searchTerm,
          status: statusFilter,
          source: sourceFilter,
          interested_vehicle: vehicleFilter,
          overdue_only: overdueOnly,
        }),
        studentEnrollmentService.getEnquirySummary(),
      ]);
      setEnquiries(listRes.items);
      setTotal(listRes.total);
      setStats(summaryRes);
    } catch (err) {
      setError((err as NormalizedApiError).message || 'Could not load enquiries.');
    } finally {
      setIsLoading(false);
    }
  }, [page, pageSize, searchTerm, statusFilter, sourceFilter, vehicleFilter, overdueOnly]);

  useEffect(() => {
    void loadLookups();
  }, [loadLookups]);

  useEffect(() => {
    void fetchData();
  }, [fetchData]);

  const handleCreate = async (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);
    setIsCreating(true);
    try {
      const created = await studentEnrollmentService.createEnquiry({
        full_name: form.full_name.trim(),
        phone: form.phone.trim(),
        email: form.email.trim() || null,
        source: form.source,
        interested_vehicle: form.interested_vehicle,
        interested_course_id: form.interested_course_id || null,
        learners_licence_status: form.learners_licence_status,
        pickup_required: form.pickup_required,
        pickup_location: form.pickup_location.trim() || null,
        assigned_staff_id: form.assigned_staff_id || null,
        next_follow_up_at: form.next_follow_up_at
          ? new Date(form.next_follow_up_at).toISOString()
          : null,
        notes: form.notes.trim() || null,
      });
      setIsCreateOpen(false);
      setForm({
        full_name: '',
        phone: '',
        email: '',
        source: 'call',
        interested_vehicle: 'car',
        interested_course_id: '',
        learners_licence_status: 'none',
        pickup_required: false,
        pickup_location: '',
        assigned_staff_id: '',
        next_follow_up_at: '',
        notes: '',
      });
      setFeedback(`Created enquiry ${created.enquiry_code} for ${created.full_name}.`);
      setPage(1);
      await fetchData();
    } catch (err) {
      setFormError((err as NormalizedApiError).message || 'Could not create enquiry.');
    } finally {
      setIsCreating(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  const columns = [
    {
      key: 'prospect',
      header: 'Prospect',
      render: (row: EnquirySummary) => (
        <div className="min-w-0">
          <Link
            to={`/office-staff/enquiries/${row.id}`}
            className="font-medium text-[#48235C] hover:text-[#6E3481] hover:underline"
          >
            {row.full_name}
          </Link>
          <p className="text-xs text-[#6E5780] font-mono">
            {row.enquiry_code} · {row.phone}
          </p>
        </div>
      ),
    },
    {
      key: 'source',
      header: 'Source & Interest',
      render: (row: EnquirySummary) => (
        <div className="text-xs space-y-0.5">
          <p className="font-medium text-[#2A1438]">
            {SOURCE_LABEL[row.source]} · {VEHICLE_LABEL[row.interested_vehicle]}
          </p>
          <p className="text-[#6E5780]">
            {row.interested_course_name || 'No course selected'} · LL: {LICENCE_LABEL[row.learners_licence_status]}
          </p>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row: EnquirySummary) => {
        const meta = ENQUIRY_STATUS_META[row.status];
        return <StatusIndicator label={meta.label} tone={meta.tone} />;
      },
    },
    {
      key: 'follow_up',
      header: 'Next follow-up',
      render: (row: EnquirySummary) => (
        <div className="text-xs">
          {row.next_follow_up_at ? (
            <span
              className={
                row.is_follow_up_overdue
                  ? 'inline-flex items-center gap-1 font-semibold text-[#991B1B]'
                  : 'text-[#4C365C]'
              }
            >
              {row.is_follow_up_overdue && <AlertTriangle className="h-3.5 w-3.5 shrink-0" />}
              {formatUtcDateTime(row.next_follow_up_at)}
            </span>
          ) : (
            <span className="text-[#7E668F]">Not scheduled</span>
          )}
          <p className="text-[#6E5780] mt-0.5">{row.assigned_staff_name || 'Unassigned'}</p>
        </div>
      ),
    },
    {
      key: 'activity',
      header: 'Activity',
      align: 'center' as const,
      render: (row: EnquirySummary) => (
        <span className="text-xs text-[#5F4770] tabular-nums">
          {row.follow_up_count} notes · {row.trial_count} trials
        </span>
      ),
    },
    {
      key: 'action',
      header: '',
      align: 'right' as const,
      render: (row: EnquirySummary) => (
        <Link
          to={`/office-staff/enquiries/${row.id}`}
          className="inline-flex items-center gap-1 text-xs font-medium text-[#6E3481] hover:text-[#48235C]"
        >
          Open <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        meta="CRM & Lead Pipeline · /api/v1/enquiries"
        title="Enquiries & Follow-Ups"
        description="Track calls, WhatsApp messages, and walk-ins from first contact through trial lessons and duplicate-safe conversion to enrollment."
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void fetchData()}
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
            >
              Refresh
            </Button>
            <Button
              size="sm"
              onClick={() => {
                setFormError(null);
                setIsCreateOpen(true);
              }}
              leftIcon={<Plus className="h-3.5 w-3.5" />}
            >
              New enquiry
            </Button>
          </>
        }
      />

      {stats && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard label="Total Enquiries" value={stats.total} detail={`${stats.new_count} new`} />
          <StatCard
            label="Overdue Follow-Ups"
            value={stats.overdue_follow_ups}
            detail="Requires callback"
          />
          <StatCard
            label="Trials Scheduled"
            value={stats.trial_scheduled_count}
            detail={`${stats.trial_completed_count} completed`}
          />
          <StatCard
            label="Converted Learners"
            value={stats.converted_count}
            detail={`${stats.lost_count} lost`}
          />
        </div>
      )}

      {feedback && (
        <div
          className="flex items-center justify-between gap-3 rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] px-4 py-2.5 text-xs text-[#166534]"
          role="status"
        >
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {feedback}
          </span>
          <button type="button" onClick={() => setFeedback(null)} className="font-medium underline cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      <Card padding="none" className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-[#EFE7F5] p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="w-full lg:max-w-xs">
            <Input
              placeholder="Search name, phone, code..."
              value={searchTerm}
              onChange={(e) => {
                setPage(1);
                setSearchTerm(e.target.value);
              }}
              leftAdornment={<Search className="h-4 w-4" />}
            />
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="w-40">
              <Select
                aria-label="Filter by status"
                value={statusFilter}
                options={[{label: 'All statuses', value: ''}, ...ENQUIRY_STATUS_OPTIONS]}
                onChange={(e) => {
                  setPage(1);
                  setStatusFilter(e.target.value as EnquiryStatus | '');
                }}
              />
            </div>
            <div className="w-36">
              <Select
                aria-label="Filter by source"
                value={sourceFilter}
                options={[{label: 'All sources', value: ''}, ...ENQUIRY_SOURCE_OPTIONS]}
                onChange={(e) => {
                  setPage(1);
                  setSourceFilter(e.target.value as EnquirySource | '');
                }}
              />
            </div>
            <div className="w-36">
              <Select
                aria-label="Filter by vehicle"
                value={vehicleFilter}
                options={[{label: 'All vehicles', value: ''}, ...VEHICLE_CATEGORY_OPTIONS]}
                onChange={(e) => {
                  setPage(1);
                  setVehicleFilter(e.target.value as VehicleCategory | '');
                }}
              />
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-medium text-[#991B1B] cursor-pointer px-1">
              <input
                type="checkbox"
                checked={overdueOnly}
                onChange={(e) => {
                  setPage(1);
                  setOverdueOnly(e.target.checked);
                }}
                className="rounded border-[#D8C7E5]"
              />
              Overdue only
            </label>
          </div>
        </div>

        {error ? (
          <div className="p-6">
            <ErrorState message={error} onRetry={() => void fetchData()} />
          </div>
        ) : (
          <DataTable
            columns={columns}
            data={enquiries}
            rowKey={(row) => row.id}
            isLoading={isLoading}
            emptyTitle="No enquiries found"
            emptyDescription="Create your first enquiry or adjust the active filters."
          />
        )}

        <div className="flex items-center justify-between border-t border-[#EFE7F5] bg-[#FAF7FC] px-4 py-3 text-xs text-[#5F4770]">
          <span className="tabular-nums">
            Showing {enquiries.length} of {total} enquiries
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

      <Modal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        size="lg"
        title="Record new enquiry"
        description="Capture prospect details once so they carry directly into trial booking and enrollment."
        footer={
          <>
            <Button variant="outline" onClick={() => setIsCreateOpen(false)} disabled={isCreating}>
              Cancel
            </Button>
            <Button type="submit" form="create-enquiry-form" isLoading={isCreating}>
              Save enquiry
            </Button>
          </>
        }
      >
        <form id="create-enquiry-form" onSubmit={handleCreate} className="space-y-4">
          {formError && (
            <div className="flex items-start gap-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2.5 text-xs text-[#991B1B]">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{formError}</span>
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Prospect name"
              required
              minLength={2}
              value={form.full_name}
              onChange={(e) => setForm((f) => ({...f, full_name: e.target.value}))}
              placeholder="Aarav Kulkarni"
            />
            <Input
              label="Phone number"
              required
              minLength={7}
              value={form.phone}
              onChange={(e) => setForm((f) => ({...f, phone: e.target.value}))}
              placeholder="+91 98765 43210"
            />
            <Input
              label="Email (optional)"
              type="email"
              value={form.email}
              onChange={(e) => setForm((f) => ({...f, email: e.target.value}))}
              placeholder="aarav@example.com"
            />
            <Select
              label="Enquiry source"
              value={form.source}
              options={ENQUIRY_SOURCE_OPTIONS}
              onChange={(e) => setForm((f) => ({...f, source: e.target.value as EnquirySource}))}
            />
            <Select
              label="Interested vehicle"
              value={form.interested_vehicle}
              options={VEHICLE_CATEGORY_OPTIONS}
              onChange={(e) =>
                setForm((f) => ({...f, interested_vehicle: e.target.value as VehicleCategory}))
              }
            />
            <Select
              label="Interested course"
              value={form.interested_course_id}
              options={[
                {label: 'Not decided yet', value: ''},
                ...courses.map((c) => ({label: `${c.name}`, value: c.id})),
              ]}
              onChange={(e) => setForm((f) => ({...f, interested_course_id: e.target.value}))}
            />
            <Select
              label="Learner's licence status"
              value={form.learners_licence_status}
              options={LICENCE_STATUS_OPTIONS}
              onChange={(e) =>
                setForm((f) => ({...f, learners_licence_status: e.target.value as LicenceStatus}))
              }
            />
            <Select
              label="Assigned staff"
              value={form.assigned_staff_id}
              options={[
                {label: 'Assign to me', value: ''},
                ...staffOptions.map((s) => ({label: s.full_name, value: s.id})),
              ]}
              onChange={(e) => setForm((f) => ({...f, assigned_staff_id: e.target.value}))}
            />
            <Input
              label="Next follow-up"
              type="datetime-local"
              value={form.next_follow_up_at}
              onChange={(e) => setForm((f) => ({...f, next_follow_up_at: e.target.value}))}
            />
            <div className="flex items-end pb-2">
              <label className="inline-flex items-center gap-2 text-sm text-[#3A1B4C] cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.pickup_required}
                  onChange={(e) => setForm((f) => ({...f, pickup_required: e.target.checked}))}
                  className="rounded border-[#D8C7E5]"
                />
                Home pickup required
              </label>
            </div>
          </div>

          {form.pickup_required && (
            <Input
              label="Pickup location"
              value={form.pickup_location}
              onChange={(e) => setForm((f) => ({...f, pickup_location: e.target.value}))}
              placeholder="Area, landmark, Pune"
            />
          )}

          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-[#3A1B4C]">Notes</label>
            <textarea
              rows={3}
              value={form.notes}
              onChange={(e) => setForm((f) => ({...f, notes: e.target.value}))}
              className="w-full rounded-lg border border-[#D8C7E5] px-3.5 py-2 text-sm text-[#2A1438] focus:border-[#6E3481] focus:outline-none focus:ring-2 focus:ring-[#6E3481]/15"
              placeholder="Preferred timing, nervousness, trial request, parent contact..."
            />
          </div>
        </form>
      </Modal>
    </div>
  );
}
