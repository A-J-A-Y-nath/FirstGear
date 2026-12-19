import React, { useEffect, useState } from 'react';
import { AlertTriangle, BellRing, Plus, Wrench } from 'lucide-react';
import { apiRequest } from '../../api';
import { useAuth } from '../../auth/AuthContext';
import { formatDate, formatINR, PERFORMANCE_LEVELS, SKILL_LIST } from '../../types';
import {
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  Input,
  LoadingSkeleton,
  Modal,
  PageHeader,
  Select,
  StatusText,
  Textarea,
  useToast,
} from '../../components/ui/Primitives';

// --- MODULE 4: SCHEDULING & BOOKINGS ---
export function SchedulingPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [bookings, setBookings] = useState<Array<{
    id: string;
    date: string;
    startTime: string;
    endTime: string;
    durationMinutes: number;
    status: string;
    learnerName: string;
    instructorName: string;
    vehicleRegistration: string;
    courseName: string;
    pickupRequested: boolean;
    pickupLocation?: string;
    hasLessonRecord: boolean;
    countedAgainstAllowance: boolean;
    rejectionReason?: string;
  }>>([]);
  const [enrollments, setEnrollments] = useState<Array<{ id: string; learnerName: string; courseName: string; status: string; remainingLessons: number }>>([]);
  const [instructors, setInstructors] = useState<Array<{ id: string; fullName: string; shiftStart: string; shiftEnd: string }>>([]);
  const [vehicles, setVehicles] = useState<Array<{ id: string; registrationNumber: string; make: string; model: string; status: string; category: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [createOpen, setCreateOpen] = useState(false);
  const [reassignTarget, setReassignTarget] = useState<(typeof bookings)[0] | null>(null);
  const [recordTarget, setRecordTarget] = useState<(typeof bookings)[0] | null>(null);
  const [bookForm, setBookForm] = useState({
    enrollmentId: '',
    instructorId: '',
    vehicleId: '',
    date: new Date().toISOString().slice(0, 10),
    startTime: '08:00',
    pickupRequested: false,
    pickupLocation: '',
  });
  const [reassignForm, setReassignForm] = useState({ instructorId: '', vehicleId: '', note: '' });
  const [lessonForm, setLessonForm] = useState({
    attendance: 'Present',
    skillsPractised: ['Steering', 'Braking'] as string[],
    overallPerformance: 'Good',
    problems: '',
    remarks: '',
    recommendedNextPractice: '',
    isPublished: true,
  });

  const canApprove = user?.role === 'OWNER' || user?.role === 'STAFF';

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const [b, i, v] = await Promise.all([
        apiRequest<typeof bookings>('/bookings'),
        apiRequest<typeof instructors>('/instructors/directory'),
        apiRequest<typeof vehicles>('/vehicles'),
      ]);
      setBookings(b);
      setInstructors(i);
      setVehicles(v);
      if (user?.role !== 'INSTRUCTOR') {
        const e = await apiRequest<typeof enrollments>('/enrollments');
        setEnrollments(e.filter((x) => x.status === 'Active' && x.remainingLessons > 0));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load schedule.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleCreateBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/bookings', { method: 'POST', body: JSON.stringify(bookForm) });
      toast(user?.role === 'LEARNER' ? 'Booking request submitted (temporary hold active).' : 'Booking confirmed.', 'success');
      setCreateOpen(false);
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Booking conflict or error.', 'error');
    }
  };

  const handleApprove = async (id: string) => {
    try {
      await apiRequest(`/bookings/${id}/approve`, { method: 'POST' });
      toast('Availability rechecked and booking confirmed.', 'success');
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Approval blocked.', 'error');
    }
  };

  const handleReject = async (id: string) => {
    try {
      await apiRequest(`/bookings/${id}/reject`, {
        method: 'POST',
        body: JSON.stringify({ reason: 'Slot unavailable upon staff review.' }),
      });
      toast('Booking rejected.', 'info');
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to reject.', 'error');
    }
  };

  const handleCancel = async (id: string) => {
    try {
      const res = await apiRequest<{ countedAgainstAllowance: boolean }>(`/bookings/${id}/cancel`, {
        method: 'POST',
        body: JSON.stringify({ reason: 'Cancelled via portal' }),
      });
      toast(
        res.countedAgainstAllowance
          ? 'Cancelled less than 3 hours prior; counted against lesson allowance.'
          : 'Booking cancelled without credit deduction.',
        'info'
      );
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Unable to cancel.', 'error');
    }
  };

  const handleSendReminders = async () => {
    try {
      const res = await apiRequest<{ remindersSent: number; targetDate: string }>('/bookings/send-reminders', { method: 'POST' });
      toast(`Sent ${res.remindersSent} day-before reminder(s) for ${res.targetDate}.`, 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to send reminders.', 'error');
    }
  };

  const handleReassign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reassignTarget) return;
    try {
      await apiRequest(`/bookings/${reassignTarget.id}/reassign`, {
        method: 'POST',
        body: JSON.stringify(reassignForm),
      });
      toast('Booking reassigned and learner notified.', 'success');
      setReassignTarget(null);
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Reassignment conflict.', 'error');
    }
  };

  const handleSaveLessonRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recordTarget) return;
    try {
      await apiRequest('/lesson-records', {
        method: 'POST',
        body: JSON.stringify({
          bookingId: recordTarget.id,
          ...lessonForm,
          skillRatings: Object.fromEntries(lessonForm.skillsPractised.map((s) => [s, lessonForm.overallPerformance])),
        }),
      });
      toast('Lesson record saved and course credit updated once.', 'success');
      setRecordTarget(null);
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not save record.', 'error');
    }
  };

  if (loading) return <LoadingSkeleton />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Lesson Scheduling"
        description="Operating hours 6:00 AM–8:00 PM. Prevents overlapping instructor, vehicle, and learner bookings and blocks unsafe vehicles."
        actions={
          <>
            {canApprove && (
              <Button variant="secondary" size="sm" onClick={() => void handleSendReminders()}>
                <BellRing className="w-3.5 h-3.5" /> Send Day-Before Reminders
              </Button>
            )}
            {user?.role !== 'INSTRUCTOR' && (
              <Button onClick={() => setCreateOpen(true)}>
                <Plus className="w-4 h-4" />
                {user?.role === 'LEARNER' ? 'Request Lesson' : 'New Booking'}
              </Button>
            )}
          </>
        }
      />

      {error && <ErrorBanner message={error} />}

      {bookings.length === 0 ? (
        <EmptyState
          title="No bookings scheduled"
          description="Practical lesson requests and confirmed slots appear here."
          action={user?.role !== 'INSTRUCTOR' ? <Button onClick={() => setCreateOpen(true)}>Schedule First Lesson</Button> : undefined}
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs font-medium text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4">Date & Time</th>
                  <th className="py-3 px-4">Learner / Course</th>
                  <th className="py-3 px-4">Instructor</th>
                  <th className="py-3 px-4">Vehicle</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {bookings.map((b) => (
                  <tr key={b.id}>
                    <td className="py-3 px-4 font-mono tabular-nums text-xs">
                      <p className="font-medium text-slate-900">{formatDate(b.date)}</p>
                      <p className="text-slate-500">{b.startTime}–{b.endTime} ({b.durationMinutes}m)</p>
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-medium text-slate-900">{b.learnerName}</p>
                      <p className="text-xs text-slate-500">{b.courseName}{b.pickupRequested ? ' · Pickup' : ''}</p>
                    </td>
                    <td className="py-3 px-4 text-slate-700 text-xs">{b.instructorName}</td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-700">{b.vehicleRegistration}</td>
                    <td className="py-3 px-4">
                      <StatusText status={b.status} />
                      {b.countedAgainstAllowance && b.status === 'Cancelled' && (
                        <p className="text-[11px] text-red-600">Credit counted</p>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right space-x-1.5 whitespace-nowrap">
                      {canApprove && (b.status === 'Pending' || b.status === 'Reschedule Requested') && (
                        <>
                          <Button size="sm" onClick={() => void handleApprove(b.id)}>Approve</Button>
                          <Button variant="ghost" size="sm" onClick={() => void handleReject(b.id)}>Reject</Button>
                        </>
                      )}
                      {canApprove && b.status === 'Confirmed' && (
                        <Button variant="secondary" size="sm" onClick={() => { setReassignTarget(b); setReassignForm({ instructorId: '', vehicleId: '', note: 'Vehicle/instructor reassignment' }); }}>
                          Reassign
                        </Button>
                      )}
                      {(user?.role === 'INSTRUCTOR' || canApprove) && b.status === 'Confirmed' && !b.hasLessonRecord && (
                        <Button size="sm" onClick={() => setRecordTarget(b)}>Record Lesson</Button>
                      )}
                      {b.status !== 'Completed' && b.status !== 'Cancelled' && b.status !== 'Rejected' && (
                        <Button variant="ghost" size="sm" onClick={() => void handleCancel(b.id)}>Cancel</Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Create Booking Modal */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Schedule Practical Lesson">
        <form onSubmit={handleCreateBooking} className="space-y-4">
          <Select label="Active Enrollment" required value={bookForm.enrollmentId} onChange={(e) => setBookForm({ ...bookForm, enrollmentId: e.target.value })}>
            <option value="">Select enrollment...</option>
            {enrollments.map((e) => (
              <option key={e.id} value={e.id}>{e.learnerName} — {e.courseName} ({e.remainingLessons} left)</option>
            ))}
          </Select>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input label="Date" type="date" required value={bookForm.date} onChange={(e) => setBookForm({ ...bookForm, date: e.target.value })} />
            <Input label="Start Time (06:00–20:00)" type="time" required value={bookForm.startTime} onChange={(e) => setBookForm({ ...bookForm, startTime: e.target.value })} />
            <Select label="Instructor" required value={bookForm.instructorId} onChange={(e) => setBookForm({ ...bookForm, instructorId: e.target.value })}>
              <option value="">Select instructor...</option>
              {instructors.map((i) => <option key={i.id} value={i.id}>{i.fullName} ({i.shiftStart}–{i.shiftEnd})</option>)}
            </Select>
            <Select label="Vehicle" required value={bookForm.vehicleId} onChange={(e) => setBookForm({ ...bookForm, vehicleId: e.target.value })}>
              <option value="">Select available vehicle...</option>
              {vehicles.filter((v) => v.status === 'Available').map((v) => (
                <option key={v.id} value={v.id}>{v.registrationNumber} — {v.make} {v.model}</option>
              ))}
            </Select>
          </div>
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={bookForm.pickupRequested} onChange={(e) => setBookForm({ ...bookForm, pickupRequested: e.target.checked })} />
            Request home pickup
          </label>
          {bookForm.pickupRequested && (
            <Input label="Pickup Location" value={bookForm.pickupLocation} onChange={(e) => setBookForm({ ...bookForm, pickupLocation: e.target.value })} />
          )}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" type="button" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button type="submit">{user?.role === 'LEARNER' ? 'Submit Request' : 'Confirm Booking'}</Button>
          </div>
        </form>
      </Modal>

      {/* Reassign Modal */}
      <Modal open={reassignTarget !== null} onClose={() => setReassignTarget(null)} title="Reassign Instructor / Vehicle">
        <form onSubmit={handleReassign} className="space-y-4">
          <Select label="New Instructor" required value={reassignForm.instructorId} onChange={(e) => setReassignForm({ ...reassignForm, instructorId: e.target.value })}>
            <option value="">Select instructor...</option>
            {instructors.map((i) => <option key={i.id} value={i.id}>{i.fullName}</option>)}
          </Select>
          <Select label="New Available Vehicle" required value={reassignForm.vehicleId} onChange={(e) => setReassignForm({ ...reassignForm, vehicleId: e.target.value })}>
            <option value="">Select vehicle...</option>
            {vehicles.filter((v) => v.status === 'Available').map((v) => (
              <option key={v.id} value={v.id}>{v.registrationNumber} — {v.make} {v.model}</option>
            ))}
          </Select>
          <Input label="Reason / Note (sent to learner)" required value={reassignForm.note} onChange={(e) => setReassignForm({ ...reassignForm, note: e.target.value })} />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" type="button" onClick={() => setReassignTarget(null)}>Cancel</Button>
            <Button type="submit">Save Reassignment</Button>
          </div>
        </form>
      </Modal>

      {/* Record Lesson Progress Modal */}
      <Modal open={recordTarget !== null} onClose={() => setRecordTarget(null)} title={`Record Lesson: ${recordTarget?.learnerName || ''}`} maxWidth="max-w-2xl">
        <form onSubmit={handleSaveLessonRecord} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Select label="Attendance" value={lessonForm.attendance} onChange={(e) => setLessonForm({ ...lessonForm, attendance: e.target.value })}>
              <option value="Present">Present</option>
              <option value="Late">Late</option>
              <option value="Absent">Absent</option>
            </Select>
            <Select label="Overall Performance" value={lessonForm.overallPerformance} onChange={(e) => setLessonForm({ ...lessonForm, overallPerformance: e.target.value })}>
              {PERFORMANCE_LEVELS.map((p) => <option key={p} value={p}>{p}</option>)}
            </Select>
          </div>
          <div>
            <p className="text-xs font-medium text-slate-700 mb-2">Skills Practised</p>
            <div className="flex flex-wrap gap-2">
              {SKILL_LIST.map((skill) => {
                const active = lessonForm.skillsPractised.includes(skill);
                return (
                  <button
                    key={skill}
                    type="button"
                    onClick={() =>
                      setLessonForm({
                        ...lessonForm,
                        skillsPractised: active
                          ? lessonForm.skillsPractised.filter((s) => s !== skill)
                          : [...lessonForm.skillsPractised, skill],
                      })
                    }
                    className={`px-2.5 py-1 text-xs rounded-md border cursor-pointer ${
                      active ? 'bg-blue-700 text-white border-blue-700' : 'bg-white text-slate-700 border-slate-300'
                    }`}
                  >
                    {skill}
                  </button>
                );
              })}
            </div>
          </div>
          <Textarea label="Problems Observed" value={lessonForm.problems} onChange={(e) => setLessonForm({ ...lessonForm, problems: e.target.value })} />
          <Textarea label="Instructor Remarks" value={lessonForm.remarks} onChange={(e) => setLessonForm({ ...lessonForm, remarks: e.target.value })} />
          <Input label="Recommended Next Practice" value={lessonForm.recommendedNextPractice} onChange={(e) => setLessonForm({ ...lessonForm, recommendedNextPractice: e.target.value })} />
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={lessonForm.isPublished} onChange={(e) => setLessonForm({ ...lessonForm, isPublished: e.target.checked })} />
            Publish progress to Learner / Parent portal
          </label>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" type="button" onClick={() => setRecordTarget(null)}>Cancel</Button>
            <Button type="submit">Complete & Deduct Credit</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

// --- MODULE 5: PROGRESS HISTORY ---
export function ProgressPage() {
  const { toast } = useToast();
  const [records, setRecords] = useState<Array<{
    id: string;
    date: string;
    startTime: string;
    endTime: string;
    learnerName: string;
    instructorName: string;
    vehicleRegistration: string;
    attendance: string;
    skillsPractised: string[];
    overallPerformance: string;
    remarks?: string;
    recommendedNextPractice?: string;
    creditDeducted: boolean;
  }>>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiRequest<typeof records>('/lesson-records')
      .then(setRecords)
      .catch((err) => toast(err instanceof Error ? err.message : 'Unable to load records.', 'error'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingSkeleton />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Lessons & Skill Progress"
        description="Published lesson assessments preserved continuously across instructor changes."
      />
      {records.length === 0 ? (
        <EmptyState title="No lesson records yet" description="Completed practical lessons and skill ratings will appear here." />
      ) : (
        <div className="space-y-4">
          {records.map((r) => (
            <Card key={r.id} className="p-5 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-semibold text-slate-900">{r.learnerName} · <span className="font-mono text-xs font-normal text-slate-500">{formatDate(r.date)} {r.startTime}–{r.endTime}</span></p>
                  <p className="text-xs text-slate-500 mt-0.5">Instructor: {r.instructorName} · Vehicle: {r.vehicleRegistration}</p>
                </div>
                <div className="flex items-center gap-3 text-xs">
                  <StatusText status={r.attendance} />
                  <span>·</span>
                  <StatusText status={r.overallPerformance} />
                </div>
              </div>
              <p className="text-xs text-slate-600">Skills practised: {r.skillsPractised.join(', ') || 'None recorded'}</p>
              {r.remarks && <p className="text-sm text-slate-700">{r.remarks}</p>}
              {r.recommendedNextPractice && <p className="text-xs text-blue-800">Next focus: {r.recommendedNextPractice}</p>}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

// --- MODULE 6: THEORY & SIMULATOR ---
export function TheorySimulatorPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [sessions, setSessions] = useState<Array<{
    id: string;
    type: string;
    title: string;
    courseCategory: string;
    date: string;
    startTime: string;
    endTime: string;
    trainerName: string;
    learnerIds: string[];
    status: string;
  }>>([]);
  const [instructors, setInstructors] = useState<Array<{ id: string; fullName: string }>>([]);
  const [learners, setLearners] = useState<Array<{ id: string; fullName: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    type: 'Theory',
    title: '',
    courseCategory: 'CAR',
    date: new Date().toISOString().slice(0, 10),
    startTime: '11:00',
    endTime: '12:00',
    trainerId: '',
    learnerIds: [] as string[],
  });

  const canManage = user?.role === 'OWNER' || user?.role === 'STAFF';

  const load = async () => {
    setLoading(true);
    try {
      const s = await apiRequest<typeof sessions>('/theory-sessions');
      setSessions(s);
      if (canManage) {
        const [i, l] = await Promise.all([
          apiRequest<typeof instructors>('/instructors/directory'),
          apiRequest<typeof learners>('/learners'),
        ]);
        setInstructors(i);
        setLearners(l);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/theory-sessions', { method: 'POST', body: JSON.stringify(form) });
      toast('Theory / simulator session scheduled.', 'success');
      setOpen(false);
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Unable to create session.', 'error');
    }
  };

  const handleComplete = async (id: string) => {
    try {
      await apiRequest(`/theory-sessions/${id}`, { method: 'PATCH', body: JSON.stringify({ status: 'Completed' }) });
      toast('Session marked completed.', 'success');
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Update failed.', 'error');
    }
  };

  if (loading) return <LoadingSkeleton />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Theory & Simulator Sessions"
        description="Managed separately from practical lessons to track road-sign classes, theory training, and simulator slots."
        actions={canManage && <Button onClick={() => setOpen(true)}><Plus className="w-4 h-4" /> Schedule Session</Button>}
      />
      {sessions.length === 0 ? (
        <EmptyState title="No sessions scheduled" description="Create classroom road-sign, theory, or simulator sessions here." />
      ) : (
        <Card className="overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs font-medium text-slate-500 border-b border-slate-200">
              <tr>
                <th className="py-3 px-4">Type</th>
                <th className="py-3 px-4">Session</th>
                <th className="py-3 px-4">Date & Time</th>
                <th className="py-3 px-4">Trainer</th>
                <th className="py-3 px-4">Status</th>
                {user?.role !== 'LEARNER' && <th className="py-3 px-4 text-right">Action</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {sessions.map((s) => (
                <tr key={s.id}>
                  <td className="py-3 px-4 text-xs font-medium text-slate-700">{s.type}</td>
                  <td className="py-3 px-4 font-medium text-slate-900">{s.title}</td>
                  <td className="py-3 px-4 font-mono text-xs tabular-nums">{formatDate(s.date)} · {s.startTime}–{s.endTime}</td>
                  <td className="py-3 px-4 text-xs text-slate-600">{s.trainerName}</td>
                  <td className="py-3 px-4"><StatusText status={s.status} /></td>
                  {user?.role !== 'LEARNER' && (
                    <td className="py-3 px-4 text-right">
                      {s.status === 'Scheduled' && <Button variant="secondary" size="sm" onClick={() => void handleComplete(s.id)}>Mark Completed</Button>}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="Schedule Theory / Simulator Session">
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Select label="Session Type" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
              <option value="Theory">Theory</option>
              <option value="Road Sign">Road Sign Class</option>
              <option value="Simulator">Simulator</option>
            </Select>
            <Select label="Trainer" required value={form.trainerId} onChange={(e) => setForm({ ...form, trainerId: e.target.value })}>
              <option value="">Select trainer...</option>
              {instructors.map((i) => <option key={i.id} value={i.id}>{i.fullName}</option>)}
            </Select>
          </div>
          <Input label="Session Title" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          <div className="grid grid-cols-3 gap-3">
            <Input label="Date" type="date" required value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
            <Input label="Start" type="time" required value={form.startTime} onChange={(e) => setForm({ ...form, startTime: e.target.value })} />
            <Input label="End" type="time" required value={form.endTime} onChange={(e) => setForm({ ...form, endTime: e.target.value })} />
          </div>
          <div>
            <p className="text-xs font-medium text-slate-700 mb-2">Assign Learners</p>
            <div className="max-h-32 overflow-y-auto border border-slate-200 rounded-lg p-2 space-y-1">
              {learners.map((l) => (
                <label key={l.id} className="flex items-center gap-2 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={form.learnerIds.includes(l.id)}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        learnerIds: e.target.checked
                          ? [...form.learnerIds, l.id]
                          : form.learnerIds.filter((x) => x !== l.id),
                      })
                    }
                  />
                  <span>{l.fullName}</span>
                </label>
              ))}
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" type="button" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit">Create Session</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

// --- MODULE 9: VEHICLES & FLEET ---
export function FleetPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [vehicles, setVehicles] = useState<Array<{
    id: string;
    registrationNumber: string;
    category: string;
    make: string;
    model: string;
    year: number;
    fuelType: string;
    insuranceExpiry: string;
    pucExpiry: string;
    fitnessExpiry: string;
    odometerKm: number;
    status: string;
    openIssuesCount: number;
    totalExpense: number;
  }>>([]);
  const [logs, setLogs] = useState<Array<{
    id: string;
    vehicleRegistration: string;
    type: string;
    title: string;
    cost: number;
    date: string;
    status: string;
    reportedByName: string;
  }>>([]);
  const [fines, setFines] = useState<Array<{
    id: string;
    vehicleRegistration: string;
    fineReference: string;
    date: string;
    reason: string;
    amount: number;
    paymentStatus: string;
    responsibleInstructorName?: string;
  }>>([]);
  const [loading, setLoading] = useState(true);
  const [addVehOpen, setAddVehOpen] = useState(false);
  const [logOpen, setLogOpen] = useState(false);
  const [fineOpen, setFineOpen] = useState(false);

  const [vehForm, setVehForm] = useState({
    registrationNumber: '',
    category: 'CAR',
    make: '',
    model: '',
    year: 2025,
    fuelType: 'Petrol',
    insuranceExpiry: '2027-06-30',
    pucExpiry: '2027-03-31',
    fitnessExpiry: '2028-12-31',
    odometerKm: 0,
  });
  const [logForm, setLogForm] = useState({
    vehicleId: '',
    type: user?.role === 'INSTRUCTOR' ? 'Breakdown' : 'Fuel',
    title: '',
    description: '',
    cost: 0,
    date: new Date().toISOString().slice(0, 10),
  });
  const [fineForm, setFineForm] = useState({
    vehicleId: '',
    fineReference: '',
    date: new Date().toISOString().slice(0, 10),
    reason: '',
    amount: 0,
    notes: '',
  });

  const canManage = user?.role === 'OWNER' || user?.role === 'STAFF';

  const load = async () => {
    setLoading(true);
    try {
      const [v, m] = await Promise.all([
        apiRequest<typeof vehicles>('/vehicles'),
        apiRequest<typeof logs>('/vehicles/maintenance'),
      ]);
      setVehicles(v);
      setLogs(m);
      if (canManage) {
        const f = await apiRequest<typeof fines>('/vehicles/fines');
        setFines(f);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleAddVehicle = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/vehicles', { method: 'POST', body: JSON.stringify(vehForm) });
      toast('Vehicle added to fleet.', 'success');
      setAddVehOpen(false);
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Unable to add vehicle.', 'error');
    }
  };

  const handleAddLog = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/vehicles/maintenance', { method: 'POST', body: JSON.stringify(logForm) });
      toast(logForm.type === 'Breakdown' ? 'Breakdown reported. Vehicle locked from new bookings until cleared.' : 'Vehicle record logged.', 'success');
      setLogOpen(false);
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to record log.', 'error');
    }
  };

  const handleClearIssue = async (id: string) => {
    try {
      await apiRequest(`/vehicles/maintenance/${id}/clear`, {
        method: 'POST',
        body: JSON.stringify({ resolutionNote: 'Inspected and cleared for safe training.' }),
      });
      toast('Vehicle cleared and returned to Available.', 'success');
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Clearance failed.', 'error');
    }
  };

  const handleAddFine = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/vehicles/fines', { method: 'POST', body: JSON.stringify(fineForm) });
      toast('Traffic fine recorded without automatic blame assignment.', 'success');
      setFineOpen(false);
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Unable to log fine.', 'error');
    }
  };

  if (loading) return <LoadingSkeleton />;

  return (
    <div className="space-y-8">
      <PageHeader
        title="Vehicles & Fleet"
        description="Track compliance expiries, fuel, maintenance, breakdowns, and traffic fines."
        actions={
          <>
            <Button variant="secondary" onClick={() => setLogOpen(true)}>
              {user?.role === 'INSTRUCTOR' ? <><AlertTriangle className="w-4 h-4" /> Report Breakdown</> : <><Wrench className="w-4 h-4" /> Log Expense / Issue</>}
            </Button>
            {canManage && <Button variant="secondary" onClick={() => setFineOpen(true)}>Log Traffic Fine</Button>}
            {canManage && <Button onClick={() => setAddVehOpen(true)}><Plus className="w-4 h-4" /> Add Vehicle</Button>}
          </>
        }
      />

      {vehicles.length === 0 ? (
        <EmptyState title="No fleet vehicles added" description="Register scooters and dual-control cars to enable lesson scheduling." />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {vehicles.map((v) => (
            <Card key={v.id} className="p-5 space-y-2">
              <div className="flex items-start justify-between">
                <p className="font-mono text-sm font-semibold text-slate-900">{v.registrationNumber}</p>
                <StatusText status={v.status} />
              </div>
              <p className="text-sm text-slate-700">{v.make} {v.model} · {v.year} · {v.fuelType}</p>
              <p className="text-xs text-slate-500 font-mono tabular-nums">
                Odometer: {v.odometerKm.toLocaleString('en-IN')} km · Expenses: {formatINR(v.totalExpense)}
              </p>
              <div className="pt-2 border-t border-slate-100 text-xs text-slate-500 space-y-0.5 tabular-nums">
                <p>Insurance: {formatDate(v.insuranceExpiry)}</p>
                <p>PUC: {formatDate(v.pucExpiry)} · Fitness: {formatDate(v.fitnessExpiry)}</p>
              </div>
            </Card>
          ))}
        </div>
      )}

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-slate-900">Maintenance, Fuel & Breakdowns</h2>
        {logs.length === 0 ? (
          <p className="text-sm text-slate-500">No vehicle logs recorded.</p>
        ) : (
          <Card className="overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs font-medium text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Vehicle</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4">Title</th>
                  <th className="py-3 px-4 text-right">Cost</th>
                  <th className="py-3 px-4">Status</th>
                  {canManage && <th className="py-3 px-4 text-right">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {logs.map((l) => (
                  <tr key={l.id}>
                    <td className="py-3 px-4 font-mono text-xs tabular-nums">{formatDate(l.date)}</td>
                    <td className="py-3 px-4 font-mono text-xs">{l.vehicleRegistration}</td>
                    <td className="py-3 px-4 text-xs">{l.type}</td>
                    <td className="py-3 px-4">{l.title}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{formatINR(l.cost)}</td>
                    <td className="py-3 px-4"><StatusText status={l.status} /></td>
                    {canManage && (
                      <td className="py-3 px-4 text-right">
                        {(l.status === 'Under Review' || l.status === 'Open') && (
                          <Button size="sm" onClick={() => void handleClearIssue(l.id)}>Clear Vehicle</Button>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        )}
      </section>

      {canManage && (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold text-slate-900">Traffic Fines</h2>
          {fines.length === 0 ? (
            <p className="text-sm text-slate-500">No traffic fines recorded.</p>
          ) : (
            <Card className="overflow-hidden">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-left text-xs font-medium text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-4">Ref</th>
                    <th className="py-3 px-4">Vehicle</th>
                    <th className="py-3 px-4">Reason</th>
                    <th className="py-3 px-4 text-right">Amount</th>
                    <th className="py-3 px-4">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {fines.map((f) => (
                    <tr key={f.id}>
                      <td className="py-3 px-4 font-mono text-xs">{f.fineReference}</td>
                      <td className="py-3 px-4 font-mono text-xs">{f.vehicleRegistration}</td>
                      <td className="py-3 px-4">{f.reason}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">{formatINR(f.amount)}</td>
                      <td className="py-3 px-4"><StatusText status={f.paymentStatus} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          )}
        </section>
      )}

      {/* Add Vehicle Modal */}
      <Modal open={addVehOpen} onClose={() => setAddVehOpen(false)} title="Add Fleet Vehicle" maxWidth="max-w-2xl">
        <form onSubmit={handleAddVehicle} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input label="Registration Number" required value={vehForm.registrationNumber} onChange={(e) => setVehForm({ ...vehForm, registrationNumber: e.target.value })} />
            <Select label="Category" value={vehForm.category} onChange={(e) => setVehForm({ ...vehForm, category: e.target.value })}>
              <option value="CAR">Car</option>
              <option value="TWO_WHEELER">Two-Wheeler</option>
            </Select>
            <Input label="Make" required value={vehForm.make} onChange={(e) => setVehForm({ ...vehForm, make: e.target.value })} />
            <Input label="Model" required value={vehForm.model} onChange={(e) => setVehForm({ ...vehForm, model: e.target.value })} />
            <Input label="Year" type="number" required value={vehForm.year} onChange={(e) => setVehForm({ ...vehForm, year: Number(e.target.value) })} />
            <Select label="Fuel Type" value={vehForm.fuelType} onChange={(e) => setVehForm({ ...vehForm, fuelType: e.target.value })}>
              <option value="Petrol">Petrol</option>
              <option value="Diesel">Diesel</option>
              <option value="CNG">CNG</option>
              <option value="Electric">Electric</option>
            </Select>
            <Input label="Insurance Expiry" type="date" required value={vehForm.insuranceExpiry} onChange={(e) => setVehForm({ ...vehForm, insuranceExpiry: e.target.value })} />
            <Input label="PUC Expiry" type="date" required value={vehForm.pucExpiry} onChange={(e) => setVehForm({ ...vehForm, pucExpiry: e.target.value })} />
            <Input label="Fitness Expiry" type="date" required value={vehForm.fitnessExpiry} onChange={(e) => setVehForm({ ...vehForm, fitnessExpiry: e.target.value })} />
            <Input label="Odometer (km)" type="number" value={vehForm.odometerKm} onChange={(e) => setVehForm({ ...vehForm, odometerKm: Number(e.target.value) })} />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" type="button" onClick={() => setAddVehOpen(false)}>Cancel</Button>
            <Button type="submit">Add Vehicle</Button>
          </div>
        </form>
      </Modal>

      {/* Maintenance / Breakdown Modal */}
      <Modal open={logOpen} onClose={() => setLogOpen(false)} title="Log Vehicle Expense or Breakdown">
        <form onSubmit={handleAddLog} className="space-y-4">
          <Select label="Vehicle" required value={logForm.vehicleId} onChange={(e) => setLogForm({ ...logForm, vehicleId: e.target.value })}>
            <option value="">Select vehicle...</option>
            {vehicles.map((v) => <option key={v.id} value={v.id}>{v.registrationNumber} — {v.make} {v.model}</option>)}
          </Select>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Select label="Type" value={logForm.type} onChange={(e) => setLogForm({ ...logForm, type: e.target.value })}>
              <option value="Breakdown">Breakdown / Safety Issue</option>
              {canManage && (
                <>
                  <option value="Fuel">Fuel</option>
                  <option value="Service">Service</option>
                  <option value="Maintenance">Maintenance</option>
                  <option value="Repair">Repair</option>
                </>
              )}
            </Select>
            <Input label="Date" type="date" required value={logForm.date} onChange={(e) => setLogForm({ ...logForm, date: e.target.value })} />
          </div>
          <Input label="Title" required value={logForm.title} onChange={(e) => setLogForm({ ...logForm, title: e.target.value })} />
          {canManage && <Input label="Cost (₹)" type="number" value={logForm.cost} onChange={(e) => setLogForm({ ...logForm, cost: Number(e.target.value) })} />}
          <Textarea label="Description" value={logForm.description} onChange={(e) => setLogForm({ ...logForm, description: e.target.value })} />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" type="button" onClick={() => setLogOpen(false)}>Cancel</Button>
            <Button type="submit">Save Log</Button>
          </div>
        </form>
      </Modal>

      {/* Traffic Fine Modal */}
      <Modal open={fineOpen} onClose={() => setFineOpen(false)} title="Record Traffic Fine">
        <form onSubmit={handleAddFine} className="space-y-4">
          <Select label="Vehicle" required value={fineForm.vehicleId} onChange={(e) => setFineForm({ ...fineForm, vehicleId: e.target.value })}>
            <option value="">Select vehicle...</option>
            {vehicles.map((v) => <option key={v.id} value={v.id}>{v.registrationNumber}</option>)}
          </Select>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input label="Challan / Reference No." required value={fineForm.fineReference} onChange={(e) => setFineForm({ ...fineForm, fineReference: e.target.value })} />
            <Input label="Amount (₹)" type="number" required value={fineForm.amount} onChange={(e) => setFineForm({ ...fineForm, amount: Number(e.target.value) })} />
            <Input label="Date" type="date" required value={fineForm.date} onChange={(e) => setFineForm({ ...fineForm, date: e.target.value })} />
          </div>
          <Input label="Reason" required value={fineForm.reason} onChange={(e) => setFineForm({ ...fineForm, reason: e.target.value })} />
          <Textarea label="Notes / Assignment Evidence" value={fineForm.notes} onChange={(e) => setFineForm({ ...fineForm, notes: e.target.value })} />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" type="button" onClick={() => setFineOpen(false)}>Cancel</Button>
            <Button type="submit">Save Fine</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
