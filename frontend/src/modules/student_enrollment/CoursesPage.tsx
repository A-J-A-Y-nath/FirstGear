import {useCallback, useEffect, useState, type FormEvent} from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Edit3,
  Plus,
  Power,
  RefreshCw,
  Search,
} from 'lucide-react';
import {useAuth} from '../../auth/useAuth';
import {
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Input,
  LoadingState,
  Modal,
  PageHeader,
  Select,
  StatusIndicator,
} from '../../components/ui';
import type {NormalizedApiError} from '../../types/api';
import {UserRole} from '../../types/auth';
import {VEHICLE_CATEGORY_OPTIONS, VEHICLE_LABEL, formatInr} from './labels';
import {studentEnrollmentService} from './service';
import type {Course, CoursePayload, VehicleCategory} from './types';

const INITIAL_FORM = {
  code: '',
  name: '',
  description: '',
  vehicle_category: 'car' as VehicleCategory,
  price_inr: '7500',
  extra_lesson_price_inr: '450',
  is_per_lesson: false,
  lesson_count: '20',
  lesson_duration_minutes: '45',
  included_services_text: '',
  includes_home_pickup: false,
  includes_theory: false,
  simulator_sessions: '0',
  includes_licence_assistance: false,
  includes_rto_test_booking: false,
  includes_test_day_vehicle: false,
  display_order: '0',
};

export function CoursesPage() {
  const {user} = useAuth();
  const isAdmin = user?.role === UserRole.ADMIN_OWNER;
  const isStaff = isAdmin || user?.role === UserRole.OFFICE_STAFF;

  const [courses, setCourses] = useState<Course[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [vehicleFilter, setVehicleFilter] = useState<VehicleCategory | ''>('');
  const [includeInactive, setIncludeInactive] = useState(true);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCourse, setEditingCourse] = useState<Course | null>(null);
  const [form, setForm] = useState(INITIAL_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const [toggleTarget, setToggleTarget] = useState<Course | null>(null);
  const [isToggling, setIsToggling] = useState(false);

  const fetchCourses = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await studentEnrollmentService.listCourses({
        page: 1,
        page_size: 100,
        include_inactive: isStaff && includeInactive,
        vehicle_category: vehicleFilter,
        search: searchTerm,
      });
      setCourses(data.items);
    } catch (err) {
      setError((err as NormalizedApiError).message || 'Unable to load courses.');
    } finally {
      setIsLoading(false);
    }
  }, [isStaff, includeInactive, vehicleFilter, searchTerm]);

  useEffect(() => {
    void fetchCourses();
  }, [fetchCourses]);

  const openCreateModal = () => {
    setEditingCourse(null);
    setForm(INITIAL_FORM);
    setFormError(null);
    setIsModalOpen(true);
  };

  const openEditModal = (course: Course) => {
    setEditingCourse(course);
    setForm({
      code: course.code,
      name: course.name,
      description: course.description || '',
      vehicle_category: course.vehicle_category,
      price_inr: String(course.price_inr),
      extra_lesson_price_inr:
        course.extra_lesson_price_inr !== null ? String(course.extra_lesson_price_inr) : '',
      is_per_lesson: course.is_per_lesson,
      lesson_count: String(course.lesson_count),
      lesson_duration_minutes: String(course.lesson_duration_minutes),
      included_services_text: (course.included_services || []).join('\n'),
      includes_home_pickup: course.includes_home_pickup,
      includes_theory: course.includes_theory,
      simulator_sessions: String(course.simulator_sessions),
      includes_licence_assistance: course.includes_licence_assistance,
      includes_rto_test_booking: course.includes_rto_test_booking,
      includes_test_day_vehicle: course.includes_test_day_vehicle,
      display_order: String(course.display_order),
    });
    setFormError(null);
    setIsModalOpen(true);
  };

  const handleSave = async (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);
    setIsSaving(true);

    const included_services = form.included_services_text
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);

    const payload: CoursePayload = {
      ...(editingCourse ? {} : {code: form.code.trim().toLowerCase()}),
      name: form.name.trim(),
      description: form.description.trim() || null,
      vehicle_category: form.vehicle_category,
      price_inr: Number(form.price_inr),
      extra_lesson_price_inr: form.extra_lesson_price_inr ? Number(form.extra_lesson_price_inr) : null,
      is_per_lesson: form.is_per_lesson,
      lesson_count: Number(form.lesson_count),
      lesson_duration_minutes: Number(form.lesson_duration_minutes),
      included_services,
      includes_home_pickup: form.includes_home_pickup,
      includes_theory: form.includes_theory,
      simulator_sessions: Number(form.simulator_sessions) || 0,
      includes_licence_assistance: form.includes_licence_assistance,
      includes_rto_test_booking: form.includes_rto_test_booking,
      includes_test_day_vehicle: form.includes_test_day_vehicle,
      display_order: Number(form.display_order) || 0,
    };

    try {
      if (editingCourse) {
        await studentEnrollmentService.updateCourse(editingCourse.id, payload);
        setFeedback(`Updated course "${payload.name}".`);
      } else {
        await studentEnrollmentService.createCourse(payload);
        setFeedback(`Created course "${payload.name}".`);
      }
      setIsModalOpen(false);
      await fetchCourses();
    } catch (err) {
      setFormError((err as NormalizedApiError).message || 'Could not save course.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleConfirm = async () => {
    if (!toggleTarget) return;
    setIsToggling(true);
    try {
      const updated = await studentEnrollmentService.toggleCourseActive(toggleTarget.id);
      setFeedback(
        `Course "${updated.name}" is now ${updated.is_active ? 'active' : 'inactive'}.`,
      );
      setToggleTarget(null);
      await fetchCourses();
    } catch (err) {
      setError((err as NormalizedApiError).message || 'Could not change course status.');
      setToggleTarget(null);
    } finally {
      setIsToggling(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        meta="Student & Enrollment · /api/v1/courses"
        title="Courses & Packages"
        description={
          isAdmin
            ? 'Configure driving school courses, pricing, lesson counts, durations, and included services dynamically.'
            : 'Live course catalog loaded directly from the FirstGear database.'
        }
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void fetchCourses()}
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
            >
              Refresh
            </Button>
            {isAdmin && (
              <Button
                size="sm"
                onClick={openCreateModal}
                leftIcon={<Plus className="h-3.5 w-3.5" />}
              >
                Add course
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
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="font-medium underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      <Card padding="sm">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="w-full sm:max-w-xs">
            <Input
              placeholder="Search courses..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              leftAdornment={<Search className="h-4 w-4" />}
            />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div className="w-44">
              <Select
                aria-label="Filter by vehicle category"
                value={vehicleFilter}
                options={[{label: 'All vehicles', value: ''}, ...VEHICLE_CATEGORY_OPTIONS]}
                onChange={(e) => setVehicleFilter(e.target.value as VehicleCategory | '')}
              />
            </div>
            {isStaff && (
              <label className="inline-flex items-center gap-2 text-xs font-medium text-[#4C365C] cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeInactive}
                  onChange={(e) => setIncludeInactive(e.target.checked)}
                  className="rounded border-[#D8C7E5] text-[#6E3481]"
                />
                Show inactive
              </label>
            )}
          </div>
        </div>
      </Card>

      {isLoading ? (
        <LoadingState label="Loading courses..." />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void fetchCourses()} />
      ) : courses.length === 0 ? (
        <Card>
          <EmptyState
            title="No courses found"
            description="No courses matched your current filter. Run the course seed or add a new course."
            action={
              isAdmin ? (
                <Button size="sm" onClick={openCreateModal} leftIcon={<Plus className="h-3.5 w-3.5" />}>
                  Add course
                </Button>
              ) : undefined
            }
          />
        </Card>
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {courses.map((course) => (
            <Card key={course.id} className="flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-mono text-[11px] text-[#6E5780]">{course.code}</p>
                    <h3 className="text-lg font-bold text-[#2A1438]">{course.name}</h3>
                    <p className="text-xs font-medium text-[#6E3481]">
                      {VEHICLE_LABEL[course.vehicle_category]}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-xl font-bold text-[#48235C] tabular-nums">
                      {formatInr(course.price_inr)}
                    </p>
                    <p className="text-[11px] text-[#6E5780]">
                      {course.is_per_lesson ? 'per lesson' : 'full package'}
                    </p>
                  </div>
                </div>

                {course.description && (
                  <p className="text-sm text-[#4C365C] leading-relaxed">{course.description}</p>
                )}

                <div className="flex flex-wrap gap-x-5 gap-y-2 border-y border-[#EFE7F5] py-3 text-xs text-[#4C365C]">
                  <span>
                    <strong className="text-[#2A1438]">{course.lesson_count}</strong> lesson
                    {course.lesson_count === 1 ? '' : 's'}
                  </span>
                  <span>
                    <strong className="text-[#2A1438]">{course.lesson_duration_minutes} min</strong>{' '}
                    each
                  </span>
                  {course.simulator_sessions > 0 && (
                    <span>
                      <strong className="text-[#2A1438]">{course.simulator_sessions}</strong>{' '}
                      simulator sessions
                    </span>
                  )}
                  {course.extra_lesson_price_inr && (
                    <span>
                      Extra: <strong className="text-[#2A1438]">{formatInr(course.extra_lesson_price_inr)}</strong>
                    </span>
                  )}
                </div>

                <ul className="space-y-1.5 text-xs text-[#4C365C]">
                  {(course.included_services || []).map((svc, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 mt-0.5 text-[#6E3481]" />
                      <span>{svc}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="flex items-center justify-between border-t border-[#EFE7F5] pt-3">
                <StatusIndicator
                  label={course.is_active ? 'Active' : 'Inactive'}
                  tone={course.is_active ? 'success' : 'neutral'}
                />
                {isAdmin && (
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      leftIcon={<Edit3 className="h-3.5 w-3.5" />}
                      onClick={() => openEditModal(course)}
                    >
                      Edit
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      leftIcon={<Power className="h-3.5 w-3.5" />}
                      onClick={() => setToggleTarget(course)}
                    >
                      {course.is_active ? 'Deactivate' : 'Activate'}
                    </Button>
                  </div>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        size="lg"
        title={editingCourse ? `Edit course: ${editingCourse.name}` : 'Create new course'}
        description="Courses are stored in PostgreSQL and immediately reflected in Enquiries and Enrollments."
        footer={
          <>
            <Button variant="outline" onClick={() => setIsModalOpen(false)} disabled={isSaving}>
              Cancel
            </Button>
            <Button type="submit" form="course-form" isLoading={isSaving}>
              {editingCourse ? 'Save changes' : 'Create course'}
            </Button>
          </>
        }
      >
        <form id="course-form" onSubmit={handleSave} className="space-y-4">
          {formError && (
            <div className="flex items-start gap-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2.5 text-xs text-[#991B1B]">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{formError}</span>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Course code"
              required
              disabled={Boolean(editingCourse)}
              pattern="[a-z0-9_]+"
              value={form.code}
              onChange={(e) => setForm((f) => ({...f, code: e.target.value}))}
              placeholder="car_weekend"
              helperText="Lowercase letters, numbers, underscores."
            />
            <Input
              label="Course name"
              required
              minLength={2}
              value={form.name}
              onChange={(e) => setForm((f) => ({...f, name: e.target.value}))}
              placeholder="Car Weekend Pack"
            />
            <Select
              label="Vehicle category"
              value={form.vehicle_category}
              options={VEHICLE_CATEGORY_OPTIONS}
              onChange={(e) =>
                setForm((f) => ({...f, vehicle_category: e.target.value as VehicleCategory}))
              }
            />
            <Input
              label="Display order"
              type="number"
              min={0}
              value={form.display_order}
              onChange={(e) => setForm((f) => ({...f, display_order: e.target.value}))}
            />
            <Input
              label="Price (INR)"
              type="number"
              min={0}
              step="0.01"
              required
              value={form.price_inr}
              onChange={(e) => setForm((f) => ({...f, price_inr: e.target.value}))}
            />
            <Input
              label="Extra lesson price (INR)"
              type="number"
              min={0}
              step="0.01"
              value={form.extra_lesson_price_inr}
              onChange={(e) => setForm((f) => ({...f, extra_lesson_price_inr: e.target.value}))}
            />
            <Input
              label="Lesson count"
              type="number"
              min={1}
              required
              value={form.lesson_count}
              onChange={(e) => setForm((f) => ({...f, lesson_count: e.target.value}))}
            />
            <Input
              label="Lesson duration (minutes)"
              type="number"
              min={15}
              required
              value={form.lesson_duration_minutes}
              onChange={(e) => setForm((f) => ({...f, lesson_duration_minutes: e.target.value}))}
            />
            <Input
              label="Simulator sessions"
              type="number"
              min={0}
              value={form.simulator_sessions}
              onChange={(e) => setForm((f) => ({...f, simulator_sessions: e.target.value}))}
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-[#3A1B4C]">Description</label>
            <textarea
              rows={2}
              value={form.description}
              onChange={(e) => setForm((f) => ({...f, description: e.target.value}))}
              className="w-full rounded-lg border border-[#D8C7E5] px-3.5 py-2 text-sm text-[#2A1438] focus:border-[#6E3481] focus:outline-none focus:ring-2 focus:ring-[#6E3481]/15"
              placeholder="Short description shown to learners and office staff..."
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-[#3A1B4C]">
              Included services (one per line)
            </label>
            <textarea
              rows={4}
              value={form.included_services_text}
              onChange={(e) => setForm((f) => ({...f, included_services_text: e.target.value}))}
              className="w-full rounded-lg border border-[#D8C7E5] px-3.5 py-2 text-sm text-[#2A1438] focus:border-[#6E3481] focus:outline-none focus:ring-2 focus:ring-[#6E3481]/15"
              placeholder={'20 dual-control car lessons (45 min each)\nHome pickup\nTheory classes'}
            />
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs text-[#3A1B4C]">
            {(
              [
                ['is_per_lesson', 'Priced per lesson (Refresher)'],
                ['includes_home_pickup', 'Home pickup included'],
                ['includes_theory', 'Theory classes included'],
                ['includes_licence_assistance', 'Licence paperwork assistance'],
                ['includes_rto_test_booking', 'RTO test booking assistance'],
                ['includes_test_day_vehicle', 'School vehicle on test day'],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form[key]}
                  onChange={(e) => setForm((f) => ({...f, [key]: e.target.checked}))}
                  className="rounded border-[#D8C7E5] text-[#6E3481]"
                />
                {label}
              </label>
            ))}
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(toggleTarget)}
        onClose={() => setToggleTarget(null)}
        onConfirm={handleToggleConfirm}
        isLoading={isToggling}
        isDanger={Boolean(toggleTarget?.is_active)}
        title={toggleTarget?.is_active ? 'Deactivate course?' : 'Activate course?'}
        description={
          toggleTarget?.is_active
            ? `"${toggleTarget.name}" will no longer be selectable for new enrollments. Existing enrollments remain untouched.`
            : `"${toggleTarget?.name}" will become available again for enquiries and enrollments.`
        }
        confirmLabel={toggleTarget?.is_active ? 'Deactivate' : 'Activate'}
      />
    </div>
  );
}
