import {useEffect, useState, type FormEvent} from 'react';
import {AlertTriangle, CalendarOff, CheckCircle2, Plus, Trash2} from 'lucide-react';
import {useAuth} from '../../auth/useAuth';
import {Button, Card, Input, Modal, PageHeader, Select, SummaryCard} from '../../components/ui';
import {UserRole} from '../../types/auth';
import {schedulingFleetService} from './service';
import {
  DAY_NAMES,
  TIME_RANGE_PRESETS,
  type AvailabilityConflict,
  type AvailabilityOverride,
  type DayPatternPreset,
  type InstructorProfile,
  type LearnerOption,
  type LearnerPreferences,
  type OverrideType,
  type TimeWindow,
} from './types';

function daysForPattern(pattern: DayPatternPreset): number[] {
  if (pattern === 'weekdays') return [0, 1, 2, 3, 4];
  if (pattern === 'weekends') return [5, 6];
  if (pattern === 'every_day') return [0, 1, 2, 3, 4, 5, 6];
  return [0, 1, 2, 3, 4];
}

export function LearnerAvailabilityPage() {
  const {user} = useAuth();
  const isStaff = user?.role === UserRole.ADMIN_OWNER || user?.role === UserRole.OFFICE_STAFF;

  const [learners, setLearners] = useState<LearnerOption[]>([]);
  const [selectedLearnerId, setSelectedLearnerId] = useState<string>('');
  const [instructors, setInstructors] = useState<InstructorProfile[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState<{tone: 'ok' | 'err'; text: string} | null>(null);

  // Preferences & recurring rules
  const [preferences, setPreferences] = useState<LearnerPreferences>({
    day_pattern: 'weekdays',
    preferred_time_ranges: ['morning'],
    preferred_lessons_per_week: 3,
    preferred_start_date: null,
    preferred_instructor_id: null,
    woman_instructor_preferred: false,
    home_pickup_required: false,
    pickup_location: '',
  });
  const [weeklyRules, setWeeklyRules] = useState<TimeWindow[]>([]);
  const [overrides, setOverrides] = useState<AvailabilityOverride[]>([]);
  const [conflicts, setConflicts] = useState<AvailabilityConflict[]>([]);

  // Custom slot builder
  const [newDay, setNewDay] = useState(0);
  const [newStart, setNewStart] = useState('09:00');
  const [newEnd, setNewEnd] = useState('12:00');

  // Date override form
  const [ovDate, setOvDate] = useState('');
  const [ovType, setOvType] = useState<OverrideType>('unavailable');
  const [ovStart, setOvStart] = useState('');
  const [ovEnd, setOvEnd] = useState('');
  const [ovReason, setOvReason] = useState('');

  // Conflict change request modal
  const [requestConflict, setRequestConflict] = useState<AvailabilityConflict | null>(null);
  const [reqType, setReqType] = useState<'reschedule' | 'cancel'>('reschedule');
  const [reqReason, setReqReason] = useState('');
  const [reqDate, setReqDate] = useState('');
  const [reqTime, setReqTime] = useState('09:00');

  const applyBundle = (bundle: {
    learner_id: string;
    preferences: LearnerPreferences | null;
    weekly_rules: TimeWindow[];
    overrides: AvailabilityOverride[];
    conflicting_bookings: AvailabilityConflict[];
  }) => {
    setSelectedLearnerId(bundle.learner_id);
    if (bundle.preferences) {
      setPreferences({
        ...bundle.preferences,
        pickup_location: bundle.preferences.pickup_location || '',
      });
    }
    setWeeklyRules(
      bundle.weekly_rules.map((r) => ({
        day_of_week: r.day_of_week,
        start_time: r.start_time.slice(0, 5),
        end_time: r.end_time.slice(0, 5),
        preset_label: r.preset_label,
      })),
    );
    setOverrides(bundle.overrides);
    setConflicts(bundle.conflicting_bookings);
  };

  useEffect(() => {
    let active = true;
    const init = async () => {
      setIsLoading(true);
      try {
        const instList = await schedulingFleetService.listInstructors();
        if (active) setInstructors(instList);
        if (isStaff) {
          const list = await schedulingFleetService.listLearners();
          if (!active) return;
          setLearners(list);
          if (list.length > 0) {
            const bundle = await schedulingFleetService.getLearnerAvailability(list[0].id);
            if (active) applyBundle(bundle);
          }
        } else {
          const bundle = await schedulingFleetService.getMyAvailability();
          if (active) applyBundle(bundle);
        }
      } catch (err: any) {
        if (active) {
          setMessage({tone: 'err', text: err?.message || 'Unable to load availability.'});
        }
      } finally {
        if (active) setIsLoading(false);
      }
    };
    void init();
    return () => {
      active = false;
    };
  }, [isStaff]);

  const handleSelectLearner = async (learnerId: string) => {
    setSelectedLearnerId(learnerId);
    setMessage(null);
    if (!learnerId) return;
    try {
      const bundle = await schedulingFleetService.getLearnerAvailability(learnerId);
      applyBundle(bundle);
    } catch (err: any) {
      setMessage({tone: 'err', text: err?.message || 'Failed to load learner availability.'});
    }
  };

  const applyPresetToPattern = (presetKey: string) => {
    const preset = TIME_RANGE_PRESETS.find((p) => p.key === presetKey);
    if (!preset) return;
    const days = daysForPattern(preferences.day_pattern);
    const additions: TimeWindow[] = days.map((d) => ({
      day_of_week: d,
      start_time: preset.start,
      end_time: preset.end,
      preset_label: preset.key,
    }));
    setWeeklyRules((prev) => {
      const existingKeys = new Set(prev.map((r) => `${r.day_of_week}-${r.start_time}-${r.end_time}`));
      const uniqueNew = additions.filter((a) => !existingKeys.has(`${a.day_of_week}-${a.start_time}-${a.end_time}`));
      return [...prev, ...uniqueNew].sort((a, b) => a.day_of_week - b.day_of_week || a.start_time.localeCompare(b.start_time));
    });
    setPreferences((p) => ({
      ...p,
      preferred_time_ranges: p.preferred_time_ranges.includes(presetKey)
        ? p.preferred_time_ranges
        : [...p.preferred_time_ranges, presetKey],
    }));
  };

  const handleAddCustomSlot = () => {
    if (newStart >= newEnd) {
      setMessage({tone: 'err', text: 'Start time must be earlier than end time.'});
      return;
    }
    setWeeklyRules((prev) => [
      ...prev,
      {day_of_week: newDay, start_time: newStart, end_time: newEnd, preset_label: 'custom'},
    ]);
  };

  const handleSaveAvailability = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedLearnerId) return;
    setIsSaving(true);
    setMessage(null);
    try {
      const payload = {preferences, weekly_rules: weeklyRules};
      const res = isStaff
        ? await schedulingFleetService.updateLearnerAvailability(selectedLearnerId, payload)
        : await schedulingFleetService.updateMyAvailability(payload);
      applyBundle(res.data);
      setMessage({tone: 'ok', text: res.message || 'Availability saved.'});
    } catch (err: any) {
      setMessage({tone: 'err', text: err?.message || 'Failed to save availability.'});
    } finally {
      setIsSaving(false);
    }
  };

  const handleAddOverride = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedLearnerId || !ovDate) return;
    setMessage(null);
    try {
      const res = await schedulingFleetService.addOverride(selectedLearnerId, {
        override_date: ovDate,
        override_type: ovType,
        start_time: ovStart || null,
        end_time: ovEnd || null,
        reason: ovReason || undefined,
      });
      applyBundle(res.data);
      setOvDate('');
      setOvStart('');
      setOvEnd('');
      setOvReason('');
      setMessage({tone: 'ok', text: res.message || 'Override added.'});
    } catch (err: any) {
      setMessage({tone: 'err', text: err?.message || 'Could not add override.'});
    }
  };

  const handleDeleteOverride = async (overrideId: string) => {
    if (!selectedLearnerId) return;
    await schedulingFleetService.deleteOverride(selectedLearnerId, overrideId);
    const bundle = isStaff
      ? await schedulingFleetService.getLearnerAvailability(selectedLearnerId)
      : await schedulingFleetService.getMyAvailability();
    applyBundle(bundle);
  };

  const handleSubmitChangeRequest = async (e: FormEvent) => {
    e.preventDefault();
    if (!requestConflict) return;
    try {
      await schedulingFleetService.requestChange({
        booking_id: requestConflict.booking_id,
        request_type: reqType,
        reason: reqReason,
        preferred_date: reqType === 'reschedule' && reqDate ? reqDate : undefined,
        preferred_start_time: reqType === 'reschedule' && reqTime ? reqTime : undefined,
      });
      setRequestConflict(null);
      setReqReason('');
      setMessage({tone: 'ok', text: 'Change request submitted for staff approval.'});
    } catch (err: any) {
      setMessage({tone: 'err', text: err?.message || 'Failed to submit change request.'});
    }
  };

  if (isLoading) {
    return <Card className="p-8 text-sm text-[#6E5780]">Loading availability settings…</Card>;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        meta="Scheduling & Availability"
        title="Learner Availability & Preferences"
        description="Configure recurring weekly slots separately from date-specific overrides. Updating availability never cancels or modifies confirmed lessons automatically."
        actions={
          isStaff && learners.length > 0 ? (
            <div className="w-64">
              <Select
                label="Learner"
                value={selectedLearnerId}
                onChange={(e) => void handleSelectLearner(e.target.value)}
                options={learners.map((l) => ({
                  value: l.id,
                  label: `${l.learner_code} · ${l.full_name}`,
                }))}
              />
            </div>
          ) : undefined
        }
      />

      {message && (
        <div
          className={`flex items-center gap-2 rounded-lg border px-4 py-3 text-sm ${
            message.tone === 'ok'
              ? 'border-[#BBF7D0] bg-[#F0FDF4] text-[#166534]'
              : 'border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]'
          }`}
        >
          {message.tone === 'ok' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertTriangle className="h-4 w-4 shrink-0" />
          )}
          <span>{message.text}</span>
        </div>
      )}

      {conflicts.length > 0 && (
        <Card className="border-[#FCD34D] bg-[#FFFBEB]">
          <div className="flex items-start gap-3">
            <AlertTriangle className="h-5 w-5 shrink-0 text-[#B45309] mt-0.5" />
            <div className="flex-1 space-y-3">
              <div>
                <h3 className="text-sm font-semibold text-[#92400E]">
                  {conflicts.length} confirmed booking(s) conflict with your updated availability
                </h3>
                <p className="text-xs text-[#92400E]/85">
                  Confirmed lessons were preserved. Submit a change request below if you want staff to reschedule or cancel one.
                </p>
              </div>
              <div className="space-y-2">
                {conflicts.map((c) => (
                  <div
                    key={c.booking_id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#FDE68A] bg-white px-3.5 py-2.5 text-xs"
                  >
                    <div>
                      <span className="font-semibold text-[#2A1438]">{c.booking_code}</span>{' '}
                      <span className="text-[#5F4770]">
                        · {c.scheduled_date} {c.start_time.slice(0, 5)}–{c.end_time.slice(0, 5)} ({c.lesson_type})
                      </span>
                      <div className="text-[#B45309] mt-0.5">{c.reason}</div>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setRequestConflict(c);
                        setReqType('reschedule');
                        setReqReason('');
                      }}
                    >
                      Request change
                    </Button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        <form onSubmit={handleSaveAvailability} className="lg:col-span-7 space-y-6">
          <SummaryCard
            title="Recurring Weekly Availability"
            subtitle="Choose a pattern preset, quick-apply common time ranges (6 AM – 8 PM), or add custom windows."
            action={
              <Button type="submit" size="sm" isLoading={isSaving}>
                Save availability
              </Button>
            }
          >
            <div className="space-y-5">
              <div className="grid gap-3 sm:grid-cols-2">
                <Select
                  label="Day pattern"
                  value={preferences.day_pattern}
                  onChange={(e) =>
                    setPreferences((p) => ({...p, day_pattern: e.target.value as DayPatternPreset}))
                  }
                  options={[
                    {value: 'weekdays', label: 'Weekdays only (Mon – Fri)'},
                    {value: 'weekends', label: 'Weekends only (Sat – Sun)'},
                    {value: 'every_day', label: 'Every day'},
                    {value: 'custom', label: 'Custom days'},
                  ]}
                />
                <Input
                  label="Preferred lessons / week"
                  type="number"
                  min={1}
                  max={14}
                  value={String(preferences.preferred_lessons_per_week)}
                  onChange={(e) =>
                    setPreferences((p) => ({
                      ...p,
                      preferred_lessons_per_week: Math.max(1, Number(e.target.value) || 1),
                    }))
                  }
                />
              </div>

              <div>
                <p className="text-xs font-medium text-[#48235C] mb-2">Quick-apply common time range</p>
                <div className="flex flex-wrap gap-2">
                  {TIME_RANGE_PRESETS.map((p) => (
                    <Button
                      key={p.key}
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => applyPresetToPattern(p.key)}
                    >
                      {p.label} ({p.start}–{p.end})
                    </Button>
                  ))}
                </div>
              </div>

              <div className="rounded-lg border border-[#EFE7F5] bg-[#FAF7FC] p-3.5">
                <p className="text-xs font-medium text-[#48235C] mb-2">Add custom day &amp; time window</p>
                <div className="grid gap-2 sm:grid-cols-4 items-end">
                  <Select
                    label="Day"
                    value={String(newDay)}
                    onChange={(e) => setNewDay(Number(e.target.value))}
                    options={DAY_NAMES.map((d, idx) => ({value: String(idx), label: d}))}
                  />
                  <Input
                    label="Start"
                    type="time"
                    value={newStart}
                    onChange={(e) => setNewStart(e.target.value)}
                  />
                  <Input
                    label="End"
                    type="time"
                    value={newEnd}
                    onChange={(e) => setNewEnd(e.target.value)}
                  />
                  <Button type="button" variant="outline" size="sm" leftIcon={<Plus className="h-3.5 w-3.5" />} onClick={handleAddCustomSlot}>
                    Add slot
                  </Button>
                </div>
              </div>

              <div className="space-y-2">
                {weeklyRules.length === 0 ? (
                  <p className="text-xs text-[#7E668F]">No weekly time ranges added yet.</p>
                ) : (
                  weeklyRules.map((rule, idx) => (
                    <div
                      key={`${rule.day_of_week}-${rule.start_time}-${rule.end_time}-${idx}`}
                      className="flex items-center justify-between rounded-lg border border-[#E8DDF0] bg-white px-3.5 py-2 text-xs"
                    >
                      <div className="flex items-center gap-3">
                        <span className="inline-flex w-10 justify-center rounded bg-[#F6ECFA] px-1.5 py-0.5 font-semibold text-[#48235C]">
                          {DAY_NAMES[rule.day_of_week]}
                        </span>
                        <span className="font-mono text-[#2A1438]">
                          {rule.start_time} – {rule.end_time}
                        </span>
                        {rule.preset_label && (
                          <span className="text-[#7E668F] capitalize">
                            ({rule.preset_label.replace('_', ' ')})
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => setWeeklyRules((prev) => prev.filter((_, i) => i !== idx))}
                        className="text-[#991B1B] hover:bg-[#FEF2F2] p-1 rounded cursor-pointer"
                        aria-label="Remove slot"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          </SummaryCard>

          <SummaryCard title="Scheduling Preferences" subtitle="Used to rank automatic scheduling suggestions.">
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="Preferred course start date"
                type="date"
                value={preferences.preferred_start_date || ''}
                onChange={(e) =>
                  setPreferences((p) => ({...p, preferred_start_date: e.target.value || null}))
                }
              />
              <Select
                label="Preferred instructor"
                value={preferences.preferred_instructor_id || ''}
                onChange={(e) =>
                  setPreferences((p) => ({...p, preferred_instructor_id: e.target.value || null}))
                }
                options={[
                  {value: '', label: 'No preference'},
                  ...instructors.map((i) => ({
                    value: i.id,
                    label: `${i.full_name} (${i.qualified_categories.join(', ')})`,
                  })),
                ]}
              />
              <label className="flex items-center gap-2 text-xs text-[#2A1438] cursor-pointer">
                <input
                  type="checkbox"
                  checked={preferences.woman_instructor_preferred}
                  onChange={(e) =>
                    setPreferences((p) => ({...p, woman_instructor_preferred: e.target.checked}))
                  }
                  className="accent-[#6E3481]"
                />
                Prefer a woman instructor
              </label>
              <label className="flex items-center gap-2 text-xs text-[#2A1438] cursor-pointer">
                <input
                  type="checkbox"
                  checked={preferences.home_pickup_required}
                  onChange={(e) =>
                    setPreferences((p) => ({...p, home_pickup_required: e.target.checked}))
                  }
                  className="accent-[#6E3481]"
                />
                Home pickup required
              </label>
              {preferences.home_pickup_required && (
                <div className="sm:col-span-2">
                  <Input
                    label="Pickup location"
                    value={preferences.pickup_location || ''}
                    onChange={(e) => setPreferences((p) => ({...p, pickup_location: e.target.value}))}
                    placeholder="Street address, landmark, or map pin"
                  />
                </div>
              )}
            </div>
          </SummaryCard>
        </form>

        <div className="lg:col-span-5 space-y-6">
          <SummaryCard
            title="Date-Specific Overrides"
            subtitle="Mark a single date unavailable or set custom available hours without changing your weekly rules."
          >
            <form onSubmit={handleAddOverride} className="space-y-3 mb-5">
              <div className="grid gap-3 sm:grid-cols-2">
                <Input
                  label="Date"
                  type="date"
                  required
                  value={ovDate}
                  onChange={(e) => setOvDate(e.target.value)}
                />
                <Select
                  label="Override type"
                  value={ovType}
                  onChange={(e) => setOvType(e.target.value as OverrideType)}
                  options={[
                    {value: 'unavailable', label: 'Unavailable'},
                    {value: 'available', label: 'Custom available hours'},
                  ]}
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Input
                  label="Start time (optional)"
                  type="time"
                  value={ovStart}
                  onChange={(e) => setOvStart(e.target.value)}
                />
                <Input
                  label="End time (optional)"
                  type="time"
                  value={ovEnd}
                  onChange={(e) => setOvEnd(e.target.value)}
                />
              </div>
              <Input
                label="Reason (optional)"
                value={ovReason}
                onChange={(e) => setOvReason(e.target.value)}
                placeholder="Exam week, travel, medical appointment..."
              />
              <Button type="submit" size="sm" variant="secondary" leftIcon={<CalendarOff className="h-3.5 w-3.5" />}>
                Add override
              </Button>
            </form>

            <div className="space-y-2 border-t border-[#EFE7F5] pt-4">
              {overrides.length === 0 ? (
                <p className="text-xs text-[#7E668F]">No date-specific overrides recorded.</p>
              ) : (
                overrides.map((ov) => (
                  <div
                    key={ov.id}
                    className="flex items-start justify-between gap-2 rounded-lg border border-[#E8DDF0] bg-[#FAF7FC] px-3 py-2.5 text-xs"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-[#2A1438]">{ov.override_date}</span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                            ov.override_type === 'unavailable'
                              ? 'bg-[#FEE2E2] text-[#991B1B]'
                              : 'bg-[#DCFCE7] text-[#166534]'
                          }`}
                        >
                          {ov.override_type}
                        </span>
                      </div>
                      <div className="text-[#5F4770] mt-0.5">
                        {ov.start_time && ov.end_time
                          ? `${ov.start_time.slice(0, 5)} – ${ov.end_time.slice(0, 5)}`
                          : 'Whole day'}
                        {ov.reason ? ` · ${ov.reason}` : ''}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleDeleteOverride(ov.id)}
                      className="text-[#991B1B] hover:bg-[#FEF2F2] p-1 rounded cursor-pointer"
                      aria-label="Delete override"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </SummaryCard>
        </div>
      </div>

      <Modal
        isOpen={Boolean(requestConflict)}
        onClose={() => setRequestConflict(null)}
        title={`Request Booking Change · ${requestConflict?.booking_code || ''}`}
        description="Staff will review and confirm this change before modifying your lesson."
      >
        <form onSubmit={handleSubmitChangeRequest} className="space-y-4">
          <Select
            label="Request type"
            value={reqType}
            onChange={(e) => setReqType(e.target.value as 'reschedule' | 'cancel')}
            options={[
              {value: 'reschedule', label: 'Reschedule lesson'},
              {value: 'cancel', label: 'Cancel lesson'},
            ]}
          />
          {reqType === 'reschedule' && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Input
                label="Preferred date"
                type="date"
                value={reqDate}
                onChange={(e) => setReqDate(e.target.value)}
              />
              <Input
                label="Preferred start time"
                type="time"
                value={reqTime}
                onChange={(e) => setReqTime(e.target.value)}
              />
            </div>
          )}
          <Input
            label="Reason"
            required
            minLength={3}
            value={reqReason}
            onChange={(e) => setReqReason(e.target.value)}
            placeholder="Explain why you need to adjust this booking"
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setRequestConflict(null)}>
              Close
            </Button>
            <Button type="submit">Submit request</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
