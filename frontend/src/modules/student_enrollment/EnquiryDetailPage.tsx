import {useCallback, useEffect, useState, type FormEvent} from 'react';
import {Link, useNavigate, useParams} from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  MessageSquarePlus,
  UserPlus,
} from 'lucide-react';
import {
  Button,
  Card,
  ErrorState,
  Input,
  LoadingState,
  Modal,
  PageHeader,
  Select,
  StatusIndicator,
} from '../../components/ui';
import type {NormalizedApiError} from '../../types/api';
import {formatUtcDateTime} from '../../utils/format';
import {
  CHANNEL_LABEL,
  ENQUIRY_STATUS_META,
  ENQUIRY_STATUS_OPTIONS,
  FOLLOW_UP_CHANNEL_OPTIONS,
  LICENCE_LABEL,
  PAYMENT_METHOD_OPTIONS,
  SOURCE_LABEL,
  TRIAL_OUTCOME_META,
  TRIAL_OUTCOME_OPTIONS,
  TRIAL_VEHICLE_OPTIONS,
  VEHICLE_LABEL,
  formatDateOnly,
  formatInr,
} from './labels';
import {studentEnrollmentService} from './service';
import type {
  Course,
  EnquiryDetail,
  EnquiryStatus,
  FollowUpChannel,
  InitialPaymentMethod,
  StaffOption,
  TrialLesson,
  TrialOutcome,
  TrialVehicleCategory,
} from './types';

export function EnquiryDetailPage() {
  const {enquiryId} = useParams<{enquiryId: string}>();
  const navigate = useNavigate();

  const [enquiry, setEnquiry] = useState<EnquiryDetail | null>(null);
  const [courses, setCourses] = useState<Course[]>([]);
  const [instructors, setInstructors] = useState<StaffOption[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Follow-up form
  const [fuOpen, setFuOpen] = useState(false);
  const [fuForm, setFuForm] = useState({
    channel: 'call' as FollowUpChannel,
    summary: '',
    outcome: '',
    next_follow_up_at: '',
    status_update: '' as EnquiryStatus | '',
  });
  const [fuSaving, setFuSaving] = useState(false);

  // Trial scheduling modal
  const [trialOpen, setTrialOpen] = useState(false);
  const [trialForm, setTrialForm] = useState({
    scheduled_date: new Date().toISOString().slice(0, 10),
    scheduled_time: '07:30',
    vehicle_category: 'car' as TrialVehicleCategory,
    instructor_id: '',
    pickup_required: false,
    pickup_location: '',
    feedback: '',
  });
  const [trialSaving, setTrialSaving] = useState(false);

  // Update trial modal
  const [editTrial, setEditTrial] = useState<TrialLesson | null>(null);
  const [editTrialOutcome, setEditTrialOutcome] = useState<TrialOutcome>('completed_interested');
  const [editTrialFeedback, setEditTrialFeedback] = useState('');

  // Convert modal
  const [convertOpen, setConvertOpen] = useState(false);
  const [convertSaving, setConvertSaving] = useState(false);
  const [convertError, setConvertError] = useState<string | null>(null);
  const [convertForm, setConvertForm] = useState({
    course_id: '',
    date_of_birth: '',
    gender: '',
    address: '',
    city: 'Pune',
    emergency_contact_name: '',
    emergency_contact_phone: '',
    emergency_contact_relation: '',
    preferred_start_date: new Date().toISOString().slice(0, 10),
    assigned_instructor_id: '',
    woman_instructor_preferred: false,
    create_enrollment: true,
    govt_fee_estimate_inr: '0',
    discount_inr: '0',
    initial_payment_amount_inr: '0',
    initial_payment_method: 'upi' as InitialPaymentMethod,
    initial_payment_reference: '',
    create_account: false,
    account_password: '',
    notes: '',
  });

  const loadAll = useCallback(async () => {
    if (!enquiryId) return;
    setIsLoading(true);
    setError(null);
    try {
      const [enq, crs, staff] = await Promise.all([
        studentEnrollmentService.getEnquiry(enquiryId),
        studentEnrollmentService.listCourses({page_size: 100}),
        studentEnrollmentService.getStaffOptions(),
      ]);
      setEnquiry(enq);
      setCourses(crs.items);
      setInstructors(staff.filter((s) => s.role === 'instructor' || s.role === 'admin_owner'));
      setConvertForm((prev) => ({
        ...prev,
        course_id: prev.course_id || enq.interested_course_id || crs.items[0]?.id || '',
      }));
      setTrialForm((prev) => ({
        ...prev,
        vehicle_category: enq.interested_vehicle === 'two_wheeler' ? 'two_wheeler' : 'car',
        pickup_required: enq.pickup_required,
        pickup_location: enq.pickup_location || '',
      }));
    } catch (err) {
      setError((err as NormalizedApiError).message || 'Could not load enquiry details.');
    } finally {
      setIsLoading(false);
    }
  }, [enquiryId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleStatusChange = async (newStatus: EnquiryStatus) => {
    if (!enquiry) return;
    try {
      const updated = await studentEnrollmentService.updateEnquiry(enquiry.id, {status: newStatus});
      setEnquiry(updated);
      setFeedback(`Status updated to ${ENQUIRY_STATUS_META[newStatus].label}.`);
    } catch (err) {
      setError((err as NormalizedApiError).message || 'Could not update status.');
    }
  };

  const handleAddFollowUp = async (e: FormEvent) => {
    e.preventDefault();
    if (!enquiry) return;
    setFuSaving(true);
    try {
      const updated = await studentEnrollmentService.addFollowUp(enquiry.id, {
        channel: fuForm.channel,
        summary: fuForm.summary.trim(),
        outcome: fuForm.outcome.trim() || null,
        next_follow_up_at: fuForm.next_follow_up_at
          ? new Date(fuForm.next_follow_up_at).toISOString()
          : null,
        status_update: fuForm.status_update || null,
      });
      setEnquiry(updated);
      setFuOpen(false);
      setFuForm({channel: 'call', summary: '', outcome: '', next_follow_up_at: '', status_update: ''});
      setFeedback('Follow-up logged.');
    } catch (err) {
      setError((err as NormalizedApiError).message || 'Failed to save follow-up.');
    } finally {
      setFuSaving(false);
    }
  };

  const handleScheduleTrial = async (e: FormEvent) => {
    e.preventDefault();
    if (!enquiry) return;
    setTrialSaving(true);
    try {
      const updated = await studentEnrollmentService.scheduleTrial(enquiry.id, {
        scheduled_date: trialForm.scheduled_date,
        scheduled_time: trialForm.scheduled_time,
        vehicle_category: trialForm.vehicle_category,
        instructor_id: trialForm.instructor_id || null,
        pickup_required: trialForm.pickup_required,
        pickup_location: trialForm.pickup_location.trim() || null,
        feedback: trialForm.feedback.trim() || null,
      });
      setEnquiry(updated);
      setTrialOpen(false);
      setFeedback('Trial lesson scheduled.');
    } catch (err) {
      setError((err as NormalizedApiError).message || 'Failed to schedule trial lesson.');
    } finally {
      setTrialSaving(false);
    }
  };

  const handleUpdateTrial = async (e: FormEvent) => {
    e.preventDefault();
    if (!enquiry || !editTrial) return;
    setTrialSaving(true);
    try {
      const updated = await studentEnrollmentService.updateTrial(enquiry.id, editTrial.id, {
        outcome: editTrialOutcome,
        feedback: editTrialFeedback.trim() || null,
      });
      setEnquiry(updated);
      setEditTrial(null);
      setFeedback('Trial outcome saved.');
    } catch (err) {
      setError((err as NormalizedApiError).message || 'Failed to update trial lesson.');
    } finally {
      setTrialSaving(false);
    }
  };

  const handleConvert = async (e: FormEvent) => {
    e.preventDefault();
    if (!enquiry) return;
    setConvertError(null);
    setConvertSaving(true);
    try {
      const result = await studentEnrollmentService.convertEnquiry(enquiry.id, {
        course_id: convertForm.course_id || null,
        date_of_birth: convertForm.date_of_birth || null,
        gender: convertForm.gender.trim() || null,
        address: convertForm.address.trim() || null,
        city: convertForm.city.trim() || 'Pune',
        emergency_contact_name: convertForm.emergency_contact_name.trim() || null,
        emergency_contact_phone: convertForm.emergency_contact_phone.trim() || null,
        emergency_contact_relation: convertForm.emergency_contact_relation.trim() || null,
        preferred_start_date: convertForm.preferred_start_date || null,
        assigned_instructor_id: convertForm.assigned_instructor_id || null,
        woman_instructor_preferred: convertForm.woman_instructor_preferred,
        create_enrollment: convertForm.create_enrollment,
        govt_fee_estimate_inr: Number(convertForm.govt_fee_estimate_inr) || 0,
        discount_inr: Number(convertForm.discount_inr) || 0,
        initial_payment_amount_inr: Number(convertForm.initial_payment_amount_inr) || 0,
        initial_payment_method: convertForm.initial_payment_method,
        initial_payment_reference: convertForm.initial_payment_reference.trim() || null,
        create_account: convertForm.create_account,
        account_password: convertForm.create_account ? convertForm.account_password : null,
        notes: convertForm.notes.trim() || null,
      });
      setConvertOpen(false);
      navigate(`/office-staff/learners/${result.learner.id}`);
    } catch (err) {
      setConvertError((err as NormalizedApiError).message || 'Conversion failed.');
    } finally {
      setConvertSaving(false);
    }
  };

  if (isLoading) return <LoadingState label="Loading enquiry..." />;
  if (error || !enquiry) return <ErrorState message={error || 'Enquiry not found.'} onRetry={() => void loadAll()} />;

  const statusMeta = ENQUIRY_STATUS_META[enquiry.status];
  const selectedCourse = courses.find((c) => c.id === convertForm.course_id);

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2 text-xs text-[#6E5780]">
        <Link to="/office-staff/enquiries" className="inline-flex items-center gap-1 hover:text-[#48235C]">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Enquiries
        </Link>
      </div>

      <PageHeader
        meta={`${enquiry.enquiry_code} · ${SOURCE_LABEL[enquiry.source]} enquiry`}
        title={enquiry.full_name}
        description={`${enquiry.phone}${enquiry.email ? ` · ${enquiry.email}` : ''}`}
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              leftIcon={<MessageSquarePlus className="h-3.5 w-3.5" />}
              onClick={() => setFuOpen(true)}
            >
              Log follow-up
            </Button>
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<Calendar className="h-3.5 w-3.5" />}
              onClick={() => setTrialOpen(true)}
            >
              Book trial
            </Button>
            {enquiry.converted_learner_id ? (
              <Link to={`/office-staff/learners/${enquiry.converted_learner_id}`}>
                <Button size="sm" leftIcon={<UserPlus className="h-3.5 w-3.5" />}>
                  View learner profile
                </Button>
              </Link>
            ) : (
              <Button
                size="sm"
                leftIcon={<UserPlus className="h-3.5 w-3.5" />}
                onClick={() => {
                  setConvertError(null);
                  setConvertOpen(true);
                }}
              >
                Convert to enrollment
              </Button>
            )}
          </>
        }
      />

      {feedback && (
        <div
          className="flex items-center justify-between rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] px-4 py-2.5 text-xs text-[#166534]"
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

      {enquiry.is_follow_up_overdue && (
        <div className="flex items-center gap-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-4 py-2.5 text-xs text-[#991B1B]">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>
            Follow-up is overdue (was due {formatUtcDateTime(enquiry.next_follow_up_at)}). Log a contact update below.
          </span>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EFE7F5] pb-4">
            <div className="space-y-1">
              <p className="text-xs font-medium text-[#6E5780]">Pipeline status</p>
              <StatusIndicator label={statusMeta.label} tone={statusMeta.tone} />
            </div>
            <div className="w-48">
              <Select
                aria-label="Update enquiry status"
                value={enquiry.status}
                options={ENQUIRY_STATUS_OPTIONS}
                onChange={(e) => void handleStatusChange(e.target.value as EnquiryStatus)}
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 text-sm">
            <div>
              <p className="text-xs text-[#6E5780]">Interested vehicle</p>
              <p className="font-medium text-[#2A1438]">{VEHICLE_LABEL[enquiry.interested_vehicle]}</p>
            </div>
            <div>
              <p className="text-xs text-[#6E5780]">Interested course</p>
              <p className="font-medium text-[#2A1438]">{enquiry.interested_course_name || 'Not selected'}</p>
            </div>
            <div>
              <p className="text-xs text-[#6E5780]">Learner's licence status</p>
              <p className="font-medium text-[#2A1438]">{LICENCE_LABEL[enquiry.learners_licence_status]}</p>
            </div>
            <div>
              <p className="text-xs text-[#6E5780]">Pickup requirement</p>
              <p className="font-medium text-[#2A1438]">
                {enquiry.pickup_required
                  ? `Required${enquiry.pickup_location ? ` — ${enquiry.pickup_location}` : ''}`
                  : 'Not required'}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#6E5780]">Assigned staff</p>
              <p className="font-medium text-[#2A1438]">{enquiry.assigned_staff_name || 'Unassigned'}</p>
            </div>
            <div>
              <p className="text-xs text-[#6E5780]">Enquiry date</p>
              <p className="font-medium text-[#2A1438]">{formatUtcDateTime(enquiry.enquiry_date)}</p>
            </div>
          </div>

          {enquiry.notes && (
            <div className="rounded-lg border border-[#EFE7F5] bg-[#FAF7FC] p-3.5 text-sm text-[#4C365C]">
              <p className="text-xs font-semibold text-[#6E3481] mb-1">Enquiry notes</p>
              <p className="whitespace-pre-wrap">{enquiry.notes}</p>
            </div>
          )}
        </Card>

        <Card className="space-y-4">
          <h3 className="text-sm font-semibold text-[#2A1438]">Trial lessons ({enquiry.trial_lessons.length})</h3>
          {enquiry.trial_lessons.length === 0 ? (
            <p className="text-xs text-[#6E5780]">No trial lessons booked yet.</p>
          ) : (
            <div className="space-y-3">
              {enquiry.trial_lessons.map((trial) => {
                const tMeta = TRIAL_OUTCOME_META[trial.outcome];
                return (
                  <div
                    key={trial.id}
                    className="rounded-lg border border-[#EFE7F5] p-3 text-xs space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#2A1438]">
                        {formatDateOnly(trial.scheduled_date)} · {trial.scheduled_time}
                      </span>
                      <StatusIndicator label={tMeta.label} tone={tMeta.tone} />
                    </div>
                    <p className="text-[#5F4770]">
                      {VEHICLE_LABEL[trial.vehicle_category]} ·{' '}
                      {trial.instructor_name || 'Instructor TBD'}
                    </p>
                    {trial.feedback && <p className="text-[#4C365C]">{trial.feedback}</p>}
                    <button
                      type="button"
                      onClick={() => {
                        setEditTrial(trial);
                        setEditTrialOutcome(trial.outcome);
                        setEditTrialFeedback(trial.feedback || '');
                      }}
                      className="text-[#6E3481] font-medium hover:underline cursor-pointer"
                    >
                      Update outcome / feedback
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      </div>

      <Card className="space-y-4">
        <h3 className="text-sm font-semibold text-[#2A1438]">
          Contact history & follow-ups ({enquiry.follow_ups.length})
        </h3>
        {enquiry.follow_ups.length === 0 ? (
          <p className="text-xs text-[#6E5780]">No follow-up notes recorded yet. Click "Log follow-up" to record the first interaction.</p>
        ) : (
          <div className="divide-y divide-[#EFE7F5]">
            {enquiry.follow_ups.map((fu) => (
              <div key={fu.id} className="py-3 space-y-1 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium text-[#2A1438]">
                    {CHANNEL_LABEL[fu.channel]} · {fu.staff_name || 'Staff'}
                  </span>
                  <span className="text-xs text-[#6E5780]">{formatUtcDateTime(fu.contacted_at)}</span>
                </div>
                <p className="text-[#4C365C]">{fu.summary}</p>
                <div className="flex flex-wrap gap-4 text-xs text-[#6E5780]">
                  {fu.outcome && <span>Outcome: {fu.outcome}</span>}
                  {fu.next_follow_up_at && (
                    <span>Next follow-up: {formatUtcDateTime(fu.next_follow_up_at)}</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Log Follow-up Modal */}
      <Modal
        isOpen={fuOpen}
        onClose={() => setFuOpen(false)}
        title="Log follow-up"
        footer={
          <>
            <Button variant="outline" onClick={() => setFuOpen(false)}>Cancel</Button>
            <Button type="submit" form="fu-form" isLoading={fuSaving}>Save note</Button>
          </>
        }
      >
        <form id="fu-form" onSubmit={handleAddFollowUp} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Select
              label="Channel"
              value={fuForm.channel}
              options={FOLLOW_UP_CHANNEL_OPTIONS}
              onChange={(e) => setFuForm((f) => ({...f, channel: e.target.value as FollowUpChannel}))}
            />
            <Select
              label="Update status (optional)"
              value={fuForm.status_update}
              options={[{label: 'Keep current', value: ''}, ...ENQUIRY_STATUS_OPTIONS]}
              onChange={(e) => setFuForm((f) => ({...f, status_update: e.target.value as EnquiryStatus | ''}))}
            />
          </div>
          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-[#3A1B4C]">Summary</label>
            <textarea
              required
              minLength={2}
              rows={3}
              value={fuForm.summary}
              onChange={(e) => setFuForm((f) => ({...f, summary: e.target.value}))}
              className="w-full rounded-lg border border-[#D8C7E5] px-3.5 py-2 text-sm text-[#2A1438]"
              placeholder="Discussed Car Learner timings and pickup..."
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Outcome"
              value={fuForm.outcome}
              onChange={(e) => setFuForm((f) => ({...f, outcome: e.target.value}))}
              placeholder="Interested in morning slot"
            />
            <Input
              label="Next follow-up"
              type="datetime-local"
              value={fuForm.next_follow_up_at}
              onChange={(e) => setFuForm((f) => ({...f, next_follow_up_at: e.target.value}))}
            />
          </div>
        </form>
      </Modal>

      {/* Book Trial Modal */}
      <Modal
        isOpen={trialOpen}
        onClose={() => setTrialOpen(false)}
        title="Schedule trial lesson"
        footer={
          <>
            <Button variant="outline" onClick={() => setTrialOpen(false)}>Cancel</Button>
            <Button type="submit" form="trial-form" isLoading={trialSaving}>Schedule trial</Button>
          </>
        }
      >
        <form id="trial-form" onSubmit={handleScheduleTrial} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Date"
              type="date"
              required
              value={trialForm.scheduled_date}
              onChange={(e) => setTrialForm((f) => ({...f, scheduled_date: e.target.value}))}
            />
            <Input
              label="Time"
              type="time"
              required
              value={trialForm.scheduled_time}
              onChange={(e) => setTrialForm((f) => ({...f, scheduled_time: e.target.value}))}
            />
            <Select
              label="Vehicle category"
              value={trialForm.vehicle_category}
              options={TRIAL_VEHICLE_OPTIONS}
              onChange={(e) =>
                setTrialForm((f) => ({...f, vehicle_category: e.target.value as TrialVehicleCategory}))
              }
            />
            <Select
              label="Instructor"
              value={trialForm.instructor_id}
              options={[
                {label: 'Assign later', value: ''},
                ...instructors.map((i) => ({label: i.full_name, value: i.id})),
              ]}
              onChange={(e) => setTrialForm((f) => ({...f, instructor_id: e.target.value}))}
            />
          </div>
          <label className="inline-flex items-center gap-2 text-sm text-[#3A1B4C] cursor-pointer">
            <input
              type="checkbox"
              checked={trialForm.pickup_required}
              onChange={(e) => setTrialForm((f) => ({...f, pickup_required: e.target.checked}))}
            />
            Home pickup required
          </label>
          {trialForm.pickup_required && (
            <Input
              label="Pickup location"
              value={trialForm.pickup_location}
              onChange={(e) => setTrialForm((f) => ({...f, pickup_location: e.target.value}))}
            />
          )}
        </form>
      </Modal>

      {/* Update Trial Modal */}
      <Modal
        isOpen={Boolean(editTrial)}
        onClose={() => setEditTrial(null)}
        title="Update trial outcome"
        footer={
          <>
            <Button variant="outline" onClick={() => setEditTrial(null)}>Cancel</Button>
            <Button type="submit" form="edit-trial-form" isLoading={trialSaving}>Save</Button>
          </>
        }
      >
        <form id="edit-trial-form" onSubmit={handleUpdateTrial} className="space-y-4">
          <Select
            label="Outcome"
            value={editTrialOutcome}
            options={TRIAL_OUTCOME_OPTIONS}
            onChange={(e) => setEditTrialOutcome(e.target.value as TrialOutcome)}
          />
          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-[#3A1B4C]">Feedback</label>
            <textarea
              rows={3}
              value={editTrialFeedback}
              onChange={(e) => setEditTrialFeedback(e.target.value)}
              className="w-full rounded-lg border border-[#D8C7E5] px-3.5 py-2 text-sm text-[#2A1438]"
              placeholder="Comfort level, readiness to enroll, instructor notes..."
            />
          </div>
        </form>
      </Modal>

      {/* Convert to Enrollment Modal */}
      <Modal
        isOpen={convertOpen}
        onClose={() => setConvertOpen(false)}
        size="lg"
        title="Convert enquiry to learner & enrollment"
        description="Reuses existing contact, vehicle, pickup, and licence information from this enquiry without creating duplicates."
        footer={
          <>
            <Button variant="outline" onClick={() => setConvertOpen(false)} disabled={convertSaving}>
              Cancel
            </Button>
            <Button type="submit" form="convert-form" isLoading={convertSaving}>
              Convert & enroll
            </Button>
          </>
        }
      >
        <form id="convert-form" onSubmit={handleConvert} className="space-y-4">
          {convertError && (
            <div className="flex items-start gap-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2.5 text-xs text-[#991B1B]">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{convertError}</span>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <Select
              label="Course"
              required
              value={convertForm.course_id}
              options={courses.map((c) => ({
                label: `${c.name} (${formatInr(c.price_inr)})`,
                value: c.id,
              }))}
              onChange={(e) => setConvertForm((f) => ({...f, course_id: e.target.value}))}
            />
            <Select
              label="Assigned instructor"
              value={convertForm.assigned_instructor_id}
              options={[
                {label: 'Assign later', value: ''},
                ...instructors.map((i) => ({label: i.full_name, value: i.id})),
              ]}
              onChange={(e) => setConvertForm((f) => ({...f, assigned_instructor_id: e.target.value}))}
            />
            <Input
              label="Preferred start date"
              type="date"
              value={convertForm.preferred_start_date}
              onChange={(e) => setConvertForm((f) => ({...f, preferred_start_date: e.target.value}))}
            />
            <Input
              label="Date of birth"
              type="date"
              value={convertForm.date_of_birth}
              onChange={(e) => setConvertForm((f) => ({...f, date_of_birth: e.target.value}))}
            />
            <Input
              label="Emergency contact name"
              value={convertForm.emergency_contact_name}
              onChange={(e) => setConvertForm((f) => ({...f, emergency_contact_name: e.target.value}))}
            />
            <Input
              label="Emergency contact phone"
              value={convertForm.emergency_contact_phone}
              onChange={(e) => setConvertForm((f) => ({...f, emergency_contact_phone: e.target.value}))}
            />
          </div>

          <Input
            label="Residential address"
            value={convertForm.address}
            onChange={(e) => setConvertForm((f) => ({...f, address: e.target.value}))}
            placeholder="Street, society, Pune"
          />

          <div className="rounded-lg border border-[#E8DDF0] bg-[#FAF7FC] p-3.5 space-y-3">
            <p className="text-xs font-semibold text-[#48235C]">
              Initial payment & Finance contract handoff
              {selectedCourse ? ` · Course fee: ${formatInr(selectedCourse.price_inr)}` : ''}
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <Input
                label="Govt licence fee estimate (INR)"
                type="number"
                min={0}
                value={convertForm.govt_fee_estimate_inr}
                onChange={(e) => setConvertForm((f) => ({...f, govt_fee_estimate_inr: e.target.value}))}
              />
              <Input
                label="Discount (INR)"
                type="number"
                min={0}
                value={convertForm.discount_inr}
                onChange={(e) => setConvertForm((f) => ({...f, discount_inr: e.target.value}))}
              />
              <Input
                label="Initial payment amount (INR)"
                type="number"
                min={0}
                value={convertForm.initial_payment_amount_inr}
                onChange={(e) => setConvertForm((f) => ({...f, initial_payment_amount_inr: e.target.value}))}
              />
              <Select
                label="Payment method"
                value={convertForm.initial_payment_method}
                options={PAYMENT_METHOD_OPTIONS}
                onChange={(e) =>
                  setConvertForm((f) => ({
                    ...f,
                    initial_payment_method: e.target.value as InitialPaymentMethod,
                  }))
                }
              />
            </div>
            <p className="text-[11px] text-[#6E5780]">
              Payment processing and GST billing sync with the shared Finance module contract (`pending_integration`).
            </p>
          </div>

          <div className="flex flex-wrap gap-5 text-xs text-[#3A1B4C]">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={convertForm.woman_instructor_preferred}
                onChange={(e) =>
                  setConvertForm((f) => ({...f, woman_instructor_preferred: e.target.checked}))
                }
              />
              Woman instructor preferred
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={convertForm.create_account}
                onChange={(e) => setConvertForm((f) => ({...f, create_account: e.target.checked}))}
              />
              Create unified Learner/Parent login
            </label>
          </div>

          {convertForm.create_account && (
            <Input
              label="Temporary login password"
              type="password"
              required
              minLength={8}
              value={convertForm.account_password}
              onChange={(e) => setConvertForm((f) => ({...f, account_password: e.target.value}))}
              helperText={`Uses enquiry email: ${enquiry.email || 'Missing — add email to enquiry first!'}`}
            />
          )}
        </form>
      </Modal>
    </div>
  );
}
