import {useCallback, useEffect, useState, type FormEvent} from 'react';
import {Link} from 'react-router-dom';
import {AlertCircle, ArrowRight, CheckCircle2, Plus, RefreshCw, Search} from 'lucide-react';
import {useAuth} from '../../auth/useAuth';
import {
  Button,
  Card,
  DataTable,
  ErrorState,
  Input,
  Modal,
  PageHeader,
  Select,
  StatusIndicator,
} from '../../components/ui';
import type {NormalizedApiError} from '../../types/api';
import {UserRole} from '../../types/auth';
import {
  DRIVING_EXPERIENCE_OPTIONS,
  EXPERIENCE_LABEL,
  LICENCE_LABEL,
  LICENCE_STATUS_OPTIONS,
  VEHICLE_CATEGORY_OPTIONS,
  VEHICLE_LABEL,
} from './labels';
import {studentEnrollmentService} from './service';
import type {
  Course,
  DrivingExperience,
  LearnerSummary,
  LicenceStatus,
  StaffOption,
  VehicleCategory,
} from './types';

export function LearnersPage() {
  const {user} = useAuth();
  const isStaff = user?.role === UserRole.ADMIN_OWNER || user?.role === UserRole.OFFICE_STAFF;

  const [learners, setLearners] = useState<LearnerSummary[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [instructors, setInstructors] = useState<StaffOption[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const pageSize = 10;

  const [searchTerm, setSearchTerm] = useState('');
  const [vehicleFilter, setVehicleFilter] = useState<VehicleCategory | ''>('');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [form, setForm] = useState({
    full_name: '',
    phone: '',
    email: '',
    date_of_birth: '',
    gender: '',
    address: '',
    city: 'Pune',
    emergency_contact_name: '',
    emergency_contact_phone: '',
    emergency_contact_relation: '',
    vehicle_preference: 'car' as VehicleCategory,
    course_preference_id: '',
    driving_experience: 'none' as DrivingExperience,
    learners_licence_status: 'none' as LicenceStatus,
    preferred_start_date: '',
    preferred_instructor_id: '',
    assigned_instructor_id: '',
    woman_instructor_preferred: false,
    pickup_required: false,
    pickup_location: '',
    create_account: false,
    account_password: '',
  });

  const loadLookups = useCallback(async () => {
    if (!isStaff) return;
    try {
      const [crs, staff] = await Promise.all([
        studentEnrollmentService.listCourses({page_size: 100}),
        studentEnrollmentService.getStaffOptions(),
      ]);
      setCourses(crs.items);
      setInstructors(staff.filter((s) => s.role === 'instructor' || s.role === 'admin_owner'));
    } catch {
      // non-blocking
    }
  }, [isStaff]);

  const fetchLearners = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await studentEnrollmentService.listLearners({
        page,
        page_size: pageSize,
        search: searchTerm,
        vehicle_preference: vehicleFilter,
      });
      setLearners(res.items);
      setTotal(res.total);
    } catch (err) {
      setError((err as NormalizedApiError).message || 'Could not load learners.');
    } finally {
      setIsLoading(false);
    }
  }, [page, pageSize, searchTerm, vehicleFilter]);

  useEffect(() => {
    void loadLookups();
  }, [loadLookups]);

  useEffect(() => {
    void fetchLearners();
  }, [fetchLearners]);

  const handleRegister = async (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);
    setIsSaving(true);
    try {
      const created = await studentEnrollmentService.createLearner({
        full_name: form.full_name.trim(),
        phone: form.phone.trim(),
        email: form.email.trim() || null,
        date_of_birth: form.date_of_birth || null,
        gender: form.gender.trim() || null,
        address: form.address.trim() || null,
        city: form.city.trim() || 'Pune',
        emergency_contact_name: form.emergency_contact_name.trim() || null,
        emergency_contact_phone: form.emergency_contact_phone.trim() || null,
        emergency_contact_relation: form.emergency_contact_relation.trim() || null,
        vehicle_preference: form.vehicle_preference,
        course_preference_id: form.course_preference_id || null,
        driving_experience: form.driving_experience,
        learners_licence_status: form.learners_licence_status,
        preferred_start_date: form.preferred_start_date || null,
        preferred_instructor_id: form.preferred_instructor_id || null,
        assigned_instructor_id: form.assigned_instructor_id || null,
        woman_instructor_preferred: form.woman_instructor_preferred,
        pickup_required: form.pickup_required,
        pickup_location: form.pickup_location.trim() || null,
        create_account: form.create_account,
        account_password: form.create_account ? form.account_password : null,
      });
      setIsModalOpen(false);
      setFeedback(`Registered learner ${created.learner_code} (${created.full_name}).`);
      setPage(1);
      await fetchLearners();
    } catch (err) {
      setFormError((err as NormalizedApiError).message || 'Could not register learner.');
    } finally {
      setIsSaving(false);
    }
  };

  const detailPrefix = isStaff ? '/office-staff/learners' : '/instructor/learners';
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  const columns = [
    {
      key: 'learner',
      header: 'Learner',
      render: (row: LearnerSummary) => (
        <div>
          <Link
            to={`${detailPrefix}/${row.id}`}
            className="font-medium text-[#48235C] hover:text-[#6E3481] hover:underline"
          >
            {row.full_name}
          </Link>
          <p className="text-xs font-mono text-[#6E5780]">
            {row.learner_code} · {row.phone}
          </p>
        </div>
      ),
    },
    {
      key: 'preferences',
      header: 'Vehicle & Course',
      render: (row: LearnerSummary) => (
        <div className="text-xs space-y-0.5">
          <p className="font-medium text-[#2A1438]">
            {VEHICLE_LABEL[row.vehicle_preference]} · {EXPERIENCE_LABEL[row.driving_experience]}
          </p>
          <p className="text-[#6E5780]">
            {row.course_preference_name || 'No preference'} · LL: {LICENCE_LABEL[row.learners_licence_status]}
          </p>
        </div>
      ),
    },
    {
      key: 'instructor',
      header: 'Assigned Instructor',
      render: (row: LearnerSummary) => (
        <div className="text-xs text-[#4C365C]">
          <p>{row.assigned_instructor_name || 'Unassigned'}</p>
          {row.woman_instructor_preferred && (
            <p className="text-[#6E3481]">Prefers woman instructor</p>
          )}
        </div>
      ),
    },
    {
      key: 'counts',
      header: 'Records',
      align: 'center' as const,
      render: (row: LearnerSummary) => (
        <span className="text-xs text-[#5F4770] tabular-nums">
          {row.enrollment_count} course{row.enrollment_count === 1 ? '' : 's'}
          {isStaff && row.document_count !== undefined ? ` · ${row.document_count} docs` : ''}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row: LearnerSummary) => (
        <StatusIndicator
          label={row.is_active ? 'Active' : 'Inactive'}
          tone={row.is_active ? 'success' : 'neutral'}
        />
      ),
    },
    {
      key: 'action',
      header: '',
      align: 'right' as const,
      render: (row: LearnerSummary) => (
        <Link
          to={`${detailPrefix}/${row.id}`}
          className="inline-flex items-center gap-1 text-xs font-medium text-[#6E3481] hover:text-[#48235C]"
        >
          View <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        meta={isStaff ? 'Learner Directory · /api/v1/learners' : 'Instructor View · Assigned Learners Only'}
        title={isStaff ? 'Learner Registrations' : 'Assigned Learners'}
        description={
          isStaff
            ? 'Manage registered learners, unified learner/parent accounts, instructor assignments, enrollments, and KYC documents.'
            : 'Read-only access to the learner information needed for your assigned lessons.'
        }
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void fetchLearners()}
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
            >
              Refresh
            </Button>
            {isStaff && (
              <Button
                size="sm"
                onClick={() => {
                  setFormError(null);
                  setIsModalOpen(true);
                }}
                leftIcon={<Plus className="h-3.5 w-3.5" />}
              >
                Register learner
              </Button>
            )}
          </>
        }
      />

      {feedback && (
        <div
          className="flex items-center justify-between gap-3 rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] px-4 py-2.5 text-xs text-[#166534]"
          role="status"
        >
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {feedback}
          </span>
          <button type="button" onClick={() => setFeedback(null)} className="underline cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      <Card padding="none" className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-[#EFE7F5] p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="w-full sm:max-w-xs">
            <Input
              placeholder="Search name, phone, FG ID..."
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
              aria-label="Filter by vehicle preference"
              value={vehicleFilter}
              options={[{label: 'All vehicles', value: ''}, ...VEHICLE_CATEGORY_OPTIONS]}
              onChange={(e) => {
                setPage(1);
                setVehicleFilter(e.target.value as VehicleCategory | '');
              }}
            />
          </div>
        </div>

        {error ? (
          <div className="p-6">
            <ErrorState message={error} onRetry={() => void fetchLearners()} />
          </div>
        ) : (
          <DataTable
            columns={columns}
            data={learners}
            rowKey={(row) => row.id}
            isLoading={isLoading}
            emptyTitle={isStaff ? 'No learners registered yet' : 'No assigned learners'}
            emptyDescription={
              isStaff
                ? 'Register a learner directly or convert an existing enquiry.'
                : 'Learners assigned to your lessons will appear here.'
            }
          />
        )}

        <div className="flex items-center justify-between border-t border-[#EFE7F5] bg-[#FAF7FC] px-4 py-3 text-xs text-[#5F4770]">
          <span className="tabular-nums">
            Showing {learners.length} of {total} learners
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
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        size="lg"
        title="Register new learner"
        description="Generates a unique learner ID (FG-YYYY-NNNN). Learner and Parent share one unified account."
        footer={
          <>
            <Button variant="outline" onClick={() => setIsModalOpen(false)} disabled={isSaving}>
              Cancel
            </Button>
            <Button type="submit" form="register-learner-form" isLoading={isSaving}>
              Register learner
            </Button>
          </>
        }
      >
        <form id="register-learner-form" onSubmit={handleRegister} className="space-y-4">
          {formError && (
            <div className="flex items-start gap-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2.5 text-xs text-[#991B1B]">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{formError}</span>
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Full name"
              required
              minLength={2}
              value={form.full_name}
              onChange={(e) => setForm((f) => ({...f, full_name: e.target.value}))}
            />
            <Input
              label="Phone number"
              required
              minLength={7}
              value={form.phone}
              onChange={(e) => setForm((f) => ({...f, phone: e.target.value}))}
            />
            <Input
              label="Email"
              type="email"
              value={form.email}
              onChange={(e) => setForm((f) => ({...f, email: e.target.value}))}
            />
            <Input
              label="Date of birth"
              type="date"
              value={form.date_of_birth}
              onChange={(e) => setForm((f) => ({...f, date_of_birth: e.target.value}))}
            />
            <Input
              label="Gender (optional)"
              value={form.gender}
              onChange={(e) => setForm((f) => ({...f, gender: e.target.value}))}
            />
            <Input
              label="City"
              value={form.city}
              onChange={(e) => setForm((f) => ({...f, city: e.target.value}))}
            />
            <Select
              label="Vehicle preference"
              value={form.vehicle_preference}
              options={VEHICLE_CATEGORY_OPTIONS}
              onChange={(e) =>
                setForm((f) => ({...f, vehicle_preference: e.target.value as VehicleCategory}))
              }
            />
            <Select
              label="Course preference"
              value={form.course_preference_id}
              options={[
                {label: 'Not decided', value: ''},
                ...courses.map((c) => ({label: c.name, value: c.id})),
              ]}
              onChange={(e) => setForm((f) => ({...f, course_preference_id: e.target.value}))}
            />
            <Select
              label="Driving experience"
              value={form.driving_experience}
              options={DRIVING_EXPERIENCE_OPTIONS}
              onChange={(e) =>
                setForm((f) => ({...f, driving_experience: e.target.value as DrivingExperience}))
              }
            />
            <Select
              label="Learner's licence status"
              value={form.learners_licence_status}
              options={LICENCE_STATUS_OPTIONS}
              onChange={(e) =>
                setForm((f) => ({...f, learners_licence_status: e.target.value as LicenceStatus}))
              }
            />
            <Input
              label="Preferred start date"
              type="date"
              value={form.preferred_start_date}
              onChange={(e) => setForm((f) => ({...f, preferred_start_date: e.target.value}))}
            />
            <Select
              label="Assigned instructor"
              value={form.assigned_instructor_id}
              options={[
                {label: 'Unassigned', value: ''},
                ...instructors.map((i) => ({label: i.full_name, value: i.id})),
              ]}
              onChange={(e) => setForm((f) => ({...f, assigned_instructor_id: e.target.value}))}
            />
            <Input
              label="Emergency contact name"
              value={form.emergency_contact_name}
              onChange={(e) => setForm((f) => ({...f, emergency_contact_name: e.target.value}))}
            />
            <Input
              label="Emergency contact phone"
              value={form.emergency_contact_phone}
              onChange={(e) => setForm((f) => ({...f, emergency_contact_phone: e.target.value}))}
            />
          </div>

          <Input
            label="Address"
            value={form.address}
            onChange={(e) => setForm((f) => ({...f, address: e.target.value}))}
          />

          <div className="flex flex-wrap gap-5 text-xs text-[#3A1B4C]">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={form.pickup_required}
                onChange={(e) => setForm((f) => ({...f, pickup_required: e.target.checked}))}
              />
              Home pickup required
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={form.woman_instructor_preferred}
                onChange={(e) =>
                  setForm((f) => ({...f, woman_instructor_preferred: e.target.checked}))
                }
              />
              Woman instructor preferred
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={form.create_account}
                onChange={(e) => setForm((f) => ({...f, create_account: e.target.checked}))}
              />
              Create shared Learner/Parent login account
            </label>
          </div>

          {form.pickup_required && (
            <Input
              label="Pickup location"
              value={form.pickup_location}
              onChange={(e) => setForm((f) => ({...f, pickup_location: e.target.value}))}
            />
          )}

          {form.create_account && (
            <Input
              label="Temporary password"
              type="password"
              required
              minLength={8}
              value={form.account_password}
              onChange={(e) => setForm((f) => ({...f, account_password: e.target.value}))}
              helperText="Requires an email address above. Creates one unified learner_parent account."
            />
          )}
        </form>
      </Modal>
    </div>
  );
}
