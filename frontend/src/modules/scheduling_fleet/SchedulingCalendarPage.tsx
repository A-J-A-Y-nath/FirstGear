import {useEffect, useMemo, useState, type FormEvent} from 'react';
import {AlertCircle, CalendarClock, Plus, Sparkles, XCircle} from 'lucide-react';
import {useAuth} from '../../auth/useAuth';
import {Button, Card, Input, Modal, PageHeader, Select, SummaryCard} from '../../components/ui';
import {UserRole} from '../../types/auth';
import {schedulingFleetService} from './service';
import type {
  InstructorProfile,
  LearnerOption,
  LessonBooking,
  LessonStatus,
  LessonType,
  SchedulingSuggestion,
  Vehicle,
} from './types';

type CalendarView = 'day' | 'week' | 'month';

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function addDaysIso(base: string, days: number): string {
  const d = new Date(`${base}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

const STATUS_STYLE: Record<LessonStatus, string> = {
  confirmed: 'bg-[#DCFCE7] text-[#166534]',
  pending_approval: 'bg-[#FEF3C7] text-[#92400E]',
  completed: 'bg-[#E0E7FF] text-[#3730A3]',
  cancelled: 'bg-[#FEE2E2] text-[#991B1B]',
  rescheduled: 'bg-[#F3E8FF] text-[#6B21A8]',
  no_show: 'bg-[#F3F4F6] text-[#4B5563]',
};

export function SchedulingCalendarPage() {
  const {user} = useAuth();
  const isStaff = user?.role === UserRole.ADMIN_OWNER || user?.role === UserRole.OFFICE_STAFF;
  const isLearner = user?.role === UserRole.LEARNER_PARENT;

  const [view, setView] = useState<CalendarView>('week');
  const [anchorDate, setAnchorDate] = useState(todayIso());
  const [bookings, setBookings] = useState<LessonBooking[]>([]);
  const [learners, setLearners] = useState<LearnerOption[]>([]);
  const [instructors, setInstructors] = useState<InstructorProfile[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [feedback, setFeedback] = useState<{tone: 'ok' | 'err'; text: string} | null>(null);

  // Filters
  const [filterInstructor, setFilterInstructor] = useState('');
  const [filterVehicle, setFilterVehicle] = useState('');
  const [filterType, setFilterType] = useState('');
  const [filterStatus, setFilterStatus] = useState('');

  // Booking modal
  const [showBook, setShowBook] = useState(false);
  const [bookLearnerId, setBookLearnerId] = useState('');
  const [bookInstructorId, setBookInstructorId] = useState('');
  const [bookVehicleId, setBookVehicleId] = useState('');
  const [bookType, setBookType] = useState<LessonType>('car');
  const [bookDate, setBookDate] = useState(todayIso());
  const [bookTime, setBookTime] = useState('09:00');
  const [bookDuration, setBookDuration] = useState('60');
  const [bookPickup, setBookPickup] = useState(false);
  const [bookPickupLoc, setBookPickupLoc] = useState('');
  const [validationMsg, setValidationMsg] = useState<string[] | null>(null);

  // Cancel modal (3-hour rule)
  const [cancelTarget, setCancelTarget] = useState<LessonBooking | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelSchoolInitiated, setCancelSchoolInitiated] = useState(false);

  // Suggestions modal
  const [showSuggest, setShowSuggest] = useState(false);
  const [sugLearnerId, setSugLearnerId] = useState('');
  const [sugType, setSugType] = useState<LessonType>('car');
  const [sugStart, setSugStart] = useState(todayIso());
  const [sugEnd, setSugEnd] = useState(addDaysIso(todayIso(), 7));
  const [suggestions, setSuggestions] = useState<SchedulingSuggestion[]>([]);

  const range = useMemo(() => {
    if (view === 'day') return {from: anchorDate, to: anchorDate};
    if (view === 'week') return {from: anchorDate, to: addDaysIso(anchorDate, 6)};
    return {from: anchorDate, to: addDaysIso(anchorDate, 29)};
  }, [view, anchorDate]);

  const loadBookings = async () => {
    const items = await schedulingFleetService.listBookings({
      date_from: range.from,
      date_to: range.to,
      instructor_id: filterInstructor || undefined,
      vehicle_id: filterVehicle || undefined,
      lesson_type: (filterType || undefined) as LessonType | undefined,
      status: (filterStatus || undefined) as LessonStatus | undefined,
    });
    setBookings(items);
  };

  useEffect(() => {
    const loadMeta = async () => {
      const [instList, vehList] = await Promise.all([
        schedulingFleetService.listInstructors(),
        schedulingFleetService.listVehicles(),
      ]);
      setInstructors(instList);
      setVehicles(vehList);
      if (instList[0]) setBookInstructorId(instList[0].id);
      if (vehList[0]) setBookVehicleId(vehList[0].id);
      if (isStaff) {
        const lList = await schedulingFleetService.listLearners();
        setLearners(lList);
        if (lList[0]) {
          setBookLearnerId(lList[0].id);
          setSugLearnerId(lList[0].id);
        }
      } else if (isLearner) {
        const bundle = await schedulingFleetService.getMyAvailability();
        setBookLearnerId(bundle.learner_id);
        setSugLearnerId(bundle.learner_id);
      }
    };
    void loadMeta();
  }, [isStaff, isLearner]);

  useEffect(() => {
    void loadBookings();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [range.from, range.to, filterInstructor, filterVehicle, filterType, filterStatus]);

  const handleValidate = async () => {
    if (!bookLearnerId || !bookInstructorId) return;
    const res = await schedulingFleetService.validateBooking({
      learner_id: bookLearnerId,
      instructor_id: bookInstructorId,
      vehicle_id: bookType === 'theory' ? null : bookVehicleId || null,
      lesson_type: bookType,
      scheduled_date: bookDate,
      start_time: bookTime,
      duration_minutes: Number(bookDuration) || 60,
      pickup_required: bookPickup,
      pickup_location: bookPickup ? bookPickupLoc : null,
    });
    setValidationMsg(
      res.is_valid
        ? [`All scheduling constraints passed! Available credits: ${res.available_credits}.`]
        : res.violations,
    );
  };

  const handleCreateBooking = async (e: FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      const created = await schedulingFleetService.createBooking({
        learner_id: bookLearnerId,
        instructor_id: bookInstructorId,
        vehicle_id: bookType === 'theory' ? null : bookVehicleId || null,
        lesson_type: bookType,
        scheduled_date: bookDate,
        start_time: bookTime,
        duration_minutes: Number(bookDuration) || 60,
        pickup_required: bookPickup,
        pickup_location: bookPickup ? bookPickupLoc : null,
      });
      setShowBook(false);
      setValidationMsg(null);
      setFeedback({tone: 'ok', text: `Booking ${created.booking_code} confirmed.`});
      await loadBookings();
    } catch (err: any) {
      setFeedback({tone: 'err', text: err?.message || 'Booking violated scheduling constraints.'});
    }
  };

  const handleCancel = async (e: FormEvent) => {
    e.preventDefault();
    if (!cancelTarget) return;
    try {
      const res = await schedulingFleetService.cancelBooking(
        cancelTarget.id,
        cancelReason,
        cancelSchoolInitiated,
      );
      setCancelTarget(null);
      setCancelReason('');
      setFeedback({
        tone: 'ok',
        text: `Cancelled ${res.booking_code}. Credit policy applied: ${res.credit_policy_applied}.`,
      });
      await loadBookings();
    } catch (err: any) {
      setFeedback({tone: 'err', text: err?.message || 'Failed to cancel booking.'});
    }
  };

  const handleGenerateSuggestions = async (e: FormEvent) => {
    e.preventDefault();
    if (!sugLearnerId) return;
    const list = await schedulingFleetService.getSuggestions({
      learner_id: sugLearnerId,
      lesson_type: sugType,
      start_date: sugStart,
      end_date: sugEnd,
      duration_minutes: Number(bookDuration) || 60,
      max_suggestions: 12,
    });
    setSuggestions(list);
  };

  const applySuggestion = (s: SchedulingSuggestion) => {
    setBookLearnerId(sugLearnerId);
    setBookInstructorId(s.instructor_id);
    setBookVehicleId(s.vehicle_id || '');
    setBookType(s.lesson_type);
    setBookDate(s.scheduled_date);
    setBookTime(s.start_time.slice(0, 5));
    setBookDuration(String(s.duration_minutes));
    setShowSuggest(false);
    setShowBook(true);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        meta="Lesson Scheduling"
        title="Schedule & Bookings"
        description="Daily, weekly, and monthly calendar with constraint validation, conflict prevention, three-hour cancellation rules, and ranked suggestions."
        actions={
          (isStaff || isLearner) ? (
            <div className="flex items-center gap-2">
              <Button variant="secondary" leftIcon={<Sparkles className="h-4 w-4" />} onClick={() => setShowSuggest(true)}>
                Suggest slots
              </Button>
              <Button leftIcon={<Plus className="h-4 w-4" />} onClick={() => setShowBook(true)}>
                New booking
              </Button>
            </div>
          ) : undefined
        }
      />

      {feedback && (
        <div
          className={`flex items-center gap-2 rounded-lg border px-4 py-3 text-xs ${
            feedback.tone === 'ok'
              ? 'border-[#BBF7D0] bg-[#F0FDF4] text-[#166534]'
              : 'border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]'
          }`}
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{feedback.text}</span>
        </div>
      )}

      <Card padding="sm">
        <div className="grid gap-3 md:grid-cols-6 items-end">
          <div className="flex gap-1">
            {(['day', 'week', 'month'] as CalendarView[]).map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setView(v)}
                className={`flex-1 rounded-lg px-2 py-2 text-xs font-medium capitalize cursor-pointer border ${
                  view === v
                    ? 'bg-[#6E3481] text-white border-[#6E3481]'
                    : 'bg-white text-[#48235C] border-[#E8DDF0]'
                }`}
              >
                {v}
              </button>
            ))}
          </div>
          <Input label="Start date" type="date" value={anchorDate} onChange={(e) => setAnchorDate(e.target.value)} />
          <Select
            label="Instructor"
            value={filterInstructor}
            onChange={(e) => setFilterInstructor(e.target.value)}
            options={[{value: '', label: 'All'}, ...instructors.map((i) => ({value: i.id, label: i.full_name}))]}
          />
          <Select
            label="Vehicle"
            value={filterVehicle}
            onChange={(e) => setFilterVehicle(e.target.value)}
            options={[
              {value: '', label: 'All'},
              ...vehicles.map((v) => ({value: v.id, label: v.registration_number})),
            ]}
          />
          <Select
            label="Lesson type"
            value={filterType}
            onChange={(e) => setFilterType(e.target.value)}
            options={[
              {value: '', label: 'All'},
              {value: 'car', label: 'Car'},
              {value: 'scooter', label: 'Scooter'},
              {value: 'theory', label: 'Theory'},
              {value: 'simulator', label: 'Simulator'},
              {value: 'refresher', label: 'Refresher'},
            ]}
          />
          <Select
            label="Status"
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            options={[
              {value: '', label: 'All'},
              {value: 'confirmed', label: 'Confirmed'},
              {value: 'completed', label: 'Completed'},
              {value: 'cancelled', label: 'Cancelled'},
              {value: 'rescheduled', label: 'Rescheduled'},
            ]}
          />
        </div>
      </Card>

      <SummaryCard
        title={`Bookings · ${range.from} → ${range.to}`}
        subtitle={`${bookings.length} lesson(s) in current ${view} view`}
      >
        {bookings.length === 0 ? (
          <div className="py-10 text-center text-sm text-[#7E668F]">
            <CalendarClock className="h-8 w-8 mx-auto mb-2 text-[#A569BD]" />
            No lessons scheduled for this period.
          </div>
        ) : (
          <div className="space-y-2.5">
            {bookings.map((b) => (
              <div
                key={b.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#E8DDF0] bg-white px-4 py-3 text-xs"
              >
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-semibold text-[#48235C]">{b.booking_code}</span>
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium capitalize ${STATUS_STYLE[b.status]}`}>
                      {b.status.replace('_', ' ')}
                    </span>
                    <span className="rounded bg-[#F6ECFA] px-2 py-0.5 text-[10px] font-medium text-[#48235C] capitalize">
                      {b.lesson_type}
                    </span>
                  </div>
                  <p className="text-[#2A1438]">
                    <strong>{b.scheduled_date}</strong> · {b.start_time.slice(0, 5)}–{b.end_time.slice(0, 5)} ({b.duration_minutes}m)
                    {b.learner_name ? ` · Learner: ${b.learner_name}` : ''}
                    {b.instructor_name ? ` · Instructor: ${b.instructor_name}` : ''}
                    {b.vehicle_label ? ` · ${b.vehicle_label}` : ''}
                  </p>
                  {b.status === 'cancelled' && (
                    <p className="text-[#991B1B]">
                      Policy: {b.credit_policy_applied} · Reason: {b.cancellation_reason}
                    </p>
                  )}
                </div>
                {b.status === 'confirmed' && (
                  <Button
                    size="sm"
                    variant="outline"
                    leftIcon={<XCircle className="h-3.5 w-3.5" />}
                    onClick={() => {
                      setCancelTarget(b);
                      setCancelReason('');
                      setCancelSchoolInitiated(false);
                    }}
                  >
                    Cancel
                  </Button>
                )}
              </div>
            ))}
          </div>
        )}
      </SummaryCard>

      <Modal
        isOpen={showBook}
        onClose={() => setShowBook(false)}
        title="Book Lesson"
        description="Validated server-side against availability, shifts, leave, qualifications, vehicle status, overlaps, operating hours (6 AM – 8 PM), pickup, and credits."
        size="lg"
      >
        <form onSubmit={handleCreateBooking} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            {isStaff && (
              <Select
                label="Learner"
                required
                value={bookLearnerId}
                onChange={(e) => setBookLearnerId(e.target.value)}
                options={learners.map((l) => ({value: l.id, label: `${l.learner_code} · ${l.full_name}`}))}
              />
            )}
            <Select
              label="Lesson type"
              value={bookType}
              onChange={(e) => setBookType(e.target.value as LessonType)}
              options={[
                {value: 'car', label: 'Car'},
                {value: 'scooter', label: 'Scooter'},
                {value: 'theory', label: 'Theory session'},
                {value: 'simulator', label: 'Simulator session'},
                {value: 'refresher', label: 'Refresher lesson'},
              ]}
            />
            <Select
              label="Instructor"
              required
              value={bookInstructorId}
              onChange={(e) => setBookInstructorId(e.target.value)}
              options={instructors.map((i) => ({
                value: i.id,
                label: `${i.full_name} (${i.qualified_categories.join(', ')})`,
              }))}
            />
            {bookType !== 'theory' && (
              <Select
                label="Vehicle"
                value={bookVehicleId}
                onChange={(e) => setBookVehicleId(e.target.value)}
                options={vehicles.map((v) => ({
                  value: v.id,
                  label: `${v.registration_number} · ${v.model} (${v.status})`,
                }))}
              />
            )}
            <Input label="Date" type="date" required value={bookDate} onChange={(e) => setBookDate(e.target.value)} />
            <div className="grid grid-cols-2 gap-2">
              <Input label="Start time" type="time" required value={bookTime} onChange={(e) => setBookTime(e.target.value)} />
              <Input label="Duration (min)" type="number" min={30} max={180} value={bookDuration} onChange={(e) => setBookDuration(e.target.value)} />
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs cursor-pointer">
            <input type="checkbox" checked={bookPickup} onChange={(e) => setBookPickup(e.target.checked)} className="accent-[#6E3481]" />
            Home pickup required
          </label>
          {bookPickup && (
            <Input label="Pickup location" required value={bookPickupLoc} onChange={(e) => setBookPickupLoc(e.target.value)} />
          )}
          {validationMsg && (
            <div className="rounded-lg border border-[#E8DDF0] bg-[#FAF7FC] p-3 text-xs space-y-1">
              {validationMsg.map((m, idx) => (
                <div key={idx}>{m}</div>
              ))}
            </div>
          )}
          <div className="flex justify-between gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => void handleValidate()}>
              Check constraints
            </Button>
            <div className="flex gap-2">
              <Button type="button" variant="outline" onClick={() => setShowBook(false)}>Cancel</Button>
              <Button type="submit">Confirm booking</Button>
            </div>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        title={`Cancel Lesson · ${cancelTarget?.booking_code || ''}`}
        description="Three-hour rule: cancelling >3h before restores credit; <3h consumes credit; school-initiated cancellations never penalize the learner."
      >
        <form onSubmit={handleCancel} className="space-y-4">
          <Input
            label="Cancellation reason"
            required
            minLength={3}
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
            placeholder="Reason for cancellation"
          />
          {!isLearner && (
            <label className="flex items-center gap-2 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={cancelSchoolInitiated}
                onChange={(e) => setCancelSchoolInitiated(e.target.checked)}
                className="accent-[#6E3481]"
              />
              School-initiated cancellation (do not penalize learner)
            </label>
          )}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setCancelTarget(null)}>Keep lesson</Button>
            <Button type="submit" variant="danger">Confirm cancel</Button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={showSuggest}
        onClose={() => setShowSuggest(false)}
        title="Automatic Scheduling Suggestions"
        description="Ranks valid slots using learner preferences, preferred/woman instructor, time ranges, and instructor workload balance."
        size="lg"
      >
        <form onSubmit={handleGenerateSuggestions} className="space-y-4 mb-4">
          <div className="grid gap-3 sm:grid-cols-2">
            {isStaff && (
              <Select
                label="Learner"
                required
                value={sugLearnerId}
                onChange={(e) => setSugLearnerId(e.target.value)}
                options={learners.map((l) => ({value: l.id, label: `${l.learner_code} · ${l.full_name}`}))}
              />
            )}
            <Select
              label="Lesson type"
              value={sugType}
              onChange={(e) => setSugType(e.target.value as LessonType)}
              options={[
                {value: 'car', label: 'Car'},
                {value: 'scooter', label: 'Scooter'},
                {value: 'theory', label: 'Theory'},
                {value: 'simulator', label: 'Simulator'},
                {value: 'refresher', label: 'Refresher'},
              ]}
            />
            <Input label="From date" type="date" required value={sugStart} onChange={(e) => setSugStart(e.target.value)} />
            <Input label="To date" type="date" required value={sugEnd} onChange={(e) => setSugEnd(e.target.value)} />
          </div>
          <Button type="submit" size="sm" leftIcon={<Sparkles className="h-3.5 w-3.5" />}>
            Generate suggestions
          </Button>
        </form>

        <div className="space-y-2 max-h-64 overflow-y-auto">
          {suggestions.length === 0 ? (
            <p className="text-xs text-[#7E668F]">Run the generator above to review ranked candidate slots.</p>
          ) : (
            suggestions.map((s, idx) => (
              <div
                key={`${s.scheduled_date}-${s.start_time}-${s.instructor_id}-${idx}`}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E8DDF0] bg-[#FAF7FC] px-3 py-2 text-xs"
              >
                <div>
                  <span className="font-semibold text-[#2A1438]">
                    {s.scheduled_date} · {s.start_time.slice(0, 5)}–{s.end_time.slice(0, 5)}
                  </span>{' '}
                  <span className="text-[#5F4770]">
                    · {s.instructor_name}
                    {s.vehicle_label ? ` · ${s.vehicle_label}` : ''}
                  </span>
                  <div className="text-[11px] text-[#6E3481]">
                    Score {s.score} · {s.score_reasons.join(', ')}
                  </div>
                </div>
                <Button size="sm" variant="secondary" onClick={() => applySuggestion(s)}>
                  Review &amp; book
                </Button>
              </div>
            ))
          )}
        </div>
      </Modal>
    </div>
  );
}
