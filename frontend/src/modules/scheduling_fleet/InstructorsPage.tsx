import {useEffect, useState, type FormEvent} from 'react';
import {CalendarDays, Plus, UserCheck} from 'lucide-react';
import {useAuth} from '../../auth/useAuth';
import {Button, Card, Input, Modal, PageHeader, Select, SummaryCard} from '../../components/ui';
import {UserRole} from '../../types/auth';
import {schedulingFleetService} from './service';
import {DAY_NAMES, type InstructorProfile, type InstructorShift} from './types';

export function InstructorsPage() {
  const {user} = useAuth();
  const canManage = user?.role === UserRole.ADMIN_OWNER || user?.role === UserRole.OFFICE_STAFF;

  const [instructors, setInstructors] = useState<InstructorProfile[]>([]);
  const [selected, setSelected] = useState<InstructorProfile | null>(null);
  const [categoryFilter, setCategoryFilter] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Create modal
  const [showCreate, setShowCreate] = useState(false);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [experienceYears, setExperienceYears] = useState('2');
  const [isWoman, setIsWoman] = useState(false);
  const [categories, setCategories] = useState<string[]>(['car']);
  const [holidays, setHolidays] = useState<number[]>([6]);

  // Shift form
  const [shiftDay, setShiftDay] = useState(0);
  const [shiftStart, setShiftStart] = useState('06:00');
  const [shiftEnd, setShiftEnd] = useState('14:00');

  // Leave form
  const [leaveType, setLeaveType] = useState('leave');
  const [leaveStart, setLeaveStart] = useState('');
  const [leaveEnd, setLeaveEnd] = useState('');
  const [leaveReason, setLeaveReason] = useState('');

  const load = async (cat?: string) => {
    setIsLoading(true);
    try {
      const list = await schedulingFleetService.listInstructors(cat || undefined);
      setInstructors(list);
      if (selected) {
        const refreshed = list.find((i) => i.id === selected.id) || null;
        setSelected(refreshed);
      } else if (list.length > 0) {
        setSelected(list[0]);
      }
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void load(categoryFilter);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [categoryFilter]);

  const toggleCategory = (cat: string) => {
    setCategories((prev) => (prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]));
  };

  const handleCreateInstructor = async (e: FormEvent) => {
    e.preventDefault();
    if (categories.length === 0) return;
    const created = await schedulingFleetService.createInstructor({
      full_name: fullName.trim(),
      phone: phone.trim(),
      email: email.trim() || null,
      experience_years: Number(experienceYears) || 0,
      is_woman: isWoman,
      qualified_categories: categories,
      weekly_holiday_days: holidays,
    });
    setShowCreate(false);
    setFullName('');
    setPhone('');
    setEmail('');
    setFeedback(`Instructor ${created.full_name} created.`);
    await load(categoryFilter);
    setSelected(created);
  };

  const handleAddShift = async (e: FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    const nextShifts: InstructorShift[] = [
      ...selected.shifts.map((s) => ({
        day_of_week: s.day_of_week,
        start_time: s.start_time.slice(0, 5),
        end_time: s.end_time.slice(0, 5),
        shift_label: s.shift_label,
        is_active: true,
      })),
      {day_of_week: shiftDay, start_time: shiftStart, end_time: shiftEnd, shift_label: 'Custom shift', is_active: true},
    ];
    const updated = await schedulingFleetService.replaceInstructorShifts(selected.id, nextShifts);
    setSelected(updated);
    setFeedback('Working shift saved.');
    await load(categoryFilter);
  };

  const handleAddLeave = async (e: FormEvent) => {
    e.preventDefault();
    if (!selected || !leaveStart || !leaveEnd) return;
    await schedulingFleetService.addInstructorLeave(selected.id, {
      leave_type: leaveType,
      start_date: leaveStart,
      end_date: leaveEnd,
      reason: leaveReason || undefined,
    });
    setLeaveStart('');
    setLeaveEnd('');
    setLeaveReason('');
    setFeedback('Leave / temporary unavailability recorded.');
    await load(categoryFilter);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        meta="Fleet & Staff"
        title="Instructors, Shifts & Leave"
        description="Manage instructor qualifications, vehicle category eligibility, weekly shifts, holidays, and temporary unavailability."
        actions={
          <div className="flex items-center gap-2">
            <Select
              label=""
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              options={[
                {value: '', label: 'All categories'},
                {value: 'car', label: 'Car'},
                {value: 'scooter', label: 'Scooter / 2-Wheeler'},
                {value: 'simulator', label: 'Simulator'},
              ]}
            />
            {canManage && (
              <Button leftIcon={<Plus className="h-4 w-4" />} onClick={() => setShowCreate(true)}>
                Add instructor
              </Button>
            )}
          </div>
        }
      />

      {feedback && (
        <div className="rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] px-4 py-2.5 text-xs text-[#166534]">
          {feedback}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-5 space-y-3">
          {isLoading ? (
            <Card className="p-6 text-sm text-[#6E5780]">Loading instructors…</Card>
          ) : instructors.length === 0 ? (
            <Card className="p-6 text-sm text-[#6E5780]">No instructors added yet.</Card>
          ) : (
            instructors.map((inst) => (
              <Card
                key={inst.id}
                padding="sm"
                className={`cursor-pointer transition-colors ${
                  selected?.id === inst.id
                    ? 'border-[#6E3481] bg-[#FAF7FC]'
                    : 'hover:border-[#A569BD]'
                }`}
                onClick={() => setSelected(inst)}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-[#2A1438]">{inst.full_name}</span>
                      <span className="text-[11px] font-mono text-[#7E668F]">{inst.employee_code}</span>
                    </div>
                    <p className="text-xs text-[#5F4770] mt-0.5">
                      {inst.phone} · {inst.experience_years} yrs exp
                      {inst.is_woman ? ' · Woman instructor' : ''}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {inst.qualified_categories.map((cat) => (
                        <span
                          key={cat}
                          className="rounded-full bg-[#F6ECFA] border border-[#E8DDF0] px-2 py-0.5 text-[10px] font-medium text-[#48235C] capitalize"
                        >
                          {cat.replace('_', ' ')}
                        </span>
                      ))}
                    </div>
                  </div>
                  <span className="rounded-full bg-[#DCFCE7] px-2 py-0.5 text-[10px] font-medium text-[#166534] capitalize">
                    {inst.employment_status.replace('_', ' ')}
                  </span>
                </div>
              </Card>
            ))
          )}
        </div>

        <div className="lg:col-span-7 space-y-6">
          {!selected ? (
            <Card className="p-8 text-sm text-[#6E5780]">Select an instructor to view shifts and leave.</Card>
          ) : (
            <>
              <SummaryCard
                title={`Working Shifts · ${selected.full_name}`}
                subtitle={`Weekly holidays: ${
                  selected.weekly_holiday_days.length
                    ? selected.weekly_holiday_days.map((d) => DAY_NAMES[d]).join(', ')
                    : 'None'
                }`}
              >
                <div className="space-y-2 mb-4">
                  {selected.shifts.length === 0 ? (
                    <p className="text-xs text-[#7E668F]">No custom shifts configured (uses school hours 06:00–20:00).</p>
                  ) : (
                    selected.shifts.map((s, idx) => (
                      <div
                        key={s.id || idx}
                        className="flex items-center justify-between rounded-lg border border-[#E8DDF0] bg-white px-3 py-2 text-xs"
                      >
                        <span className="font-semibold text-[#48235C]">{DAY_NAMES[s.day_of_week]}</span>
                        <span className="font-mono text-[#2A1438]">
                          {s.start_time.slice(0, 5)} – {s.end_time.slice(0, 5)}
                        </span>
                      </div>
                    ))
                  )}
                </div>

                {canManage && (
                  <form onSubmit={handleAddShift} className="grid gap-2 sm:grid-cols-4 items-end border-t border-[#EFE7F5] pt-4">
                    <Select
                      label="Day"
                      value={String(shiftDay)}
                      onChange={(e) => setShiftDay(Number(e.target.value))}
                      options={DAY_NAMES.map((d, idx) => ({value: String(idx), label: d}))}
                    />
                    <Input label="Start" type="time" value={shiftStart} onChange={(e) => setShiftStart(e.target.value)} />
                    <Input label="End" type="time" value={shiftEnd} onChange={(e) => setShiftEnd(e.target.value)} />
                    <Button type="submit" size="sm" variant="secondary" leftIcon={<CalendarDays className="h-3.5 w-3.5" />}>
                      Add shift
                    </Button>
                  </form>
                )}
              </SummaryCard>

              <SummaryCard title="Leave & Temporary Unavailability" subtitle="Approved leave blocks scheduling automatically.">
                <div className="space-y-2 mb-4">
                  {selected.leaves.length === 0 ? (
                    <p className="text-xs text-[#7E668F]">No leave records logged.</p>
                  ) : (
                    selected.leaves.map((l) => (
                      <div
                        key={l.id}
                        className="flex items-center justify-between rounded-lg border border-[#E8DDF0] bg-[#FAF7FC] px-3 py-2 text-xs"
                      >
                        <div>
                          <span className="font-semibold text-[#2A1438]">
                            {l.start_date} → {l.end_date}
                          </span>
                          <span className="text-[#5F4770]">
                            {' '}
                            · {l.leave_type.replace('_', ' ')}
                            {l.reason ? ` (${l.reason})` : ''}
                          </span>
                        </div>
                        <span className="rounded-full bg-[#FEF3C7] px-2 py-0.5 text-[10px] font-medium text-[#92400E] capitalize">
                          {l.status}
                        </span>
                      </div>
                    ))
                  )}
                </div>

                <form onSubmit={handleAddLeave} className="grid gap-3 sm:grid-cols-2 border-t border-[#EFE7F5] pt-4">
                  <Select
                    label="Type"
                    value={leaveType}
                    onChange={(e) => setLeaveType(e.target.value)}
                    options={[
                      {value: 'leave', label: 'Planned leave'},
                      {value: 'temporary_unavailable', label: 'Temporary unavailability'},
                      {value: 'sick', label: 'Sick leave'},
                      {value: 'emergency', label: 'Emergency'},
                    ]}
                  />
                  <Input
                    label="Reason"
                    value={leaveReason}
                    onChange={(e) => setLeaveReason(e.target.value)}
                    placeholder="Personal, medical, training…"
                  />
                  <Input label="Start date" type="date" required value={leaveStart} onChange={(e) => setLeaveStart(e.target.value)} />
                  <Input label="End date" type="date" required value={leaveEnd} onChange={(e) => setLeaveEnd(e.target.value)} />
                  <div className="sm:col-span-2 flex justify-end">
                    <Button type="submit" size="sm" leftIcon={<UserCheck className="h-3.5 w-3.5" />}>
                      Record leave
                    </Button>
                  </div>
                </form>
              </SummaryCard>
            </>
          )}
        </div>
      </div>

      <Modal
        isOpen={showCreate}
        onClose={() => setShowCreate(false)}
        title="Add Instructor Profile"
        description="Assign qualified vehicle categories so the scheduler only books eligible lessons."
      >
        <form onSubmit={handleCreateInstructor} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Input label="Full name" required value={fullName} onChange={(e) => setFullName(e.target.value)} />
            <Input label="Phone" required value={phone} onChange={(e) => setPhone(e.target.value)} />
            <Input label="Email (optional)" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            <Input
              label="Experience (years)"
              type="number"
              min={0}
              value={experienceYears}
              onChange={(e) => setExperienceYears(e.target.value)}
            />
          </div>
          <div>
            <p className="text-xs font-medium text-[#48235C] mb-1.5">Qualified vehicle categories</p>
            <div className="flex flex-wrap gap-3 text-xs">
              {['car', 'scooter', 'two_wheeler', 'simulator'].map((cat) => (
                <label key={cat} className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={categories.includes(cat)}
                    onChange={() => toggleCategory(cat)}
                    className="accent-[#6E3481]"
                  />
                  <span className="capitalize">{cat.replace('_', ' ')}</span>
                </label>
              ))}
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs cursor-pointer">
            <input type="checkbox" checked={isWoman} onChange={(e) => setIsWoman(e.target.checked)} className="accent-[#6E3481]" />
            Woman instructor (used for learner preference matching)
          </label>
          <div>
            <p className="text-xs font-medium text-[#48235C] mb-1.5">Weekly holiday days</p>
            <div className="flex flex-wrap gap-2">
              {DAY_NAMES.map((d, idx) => (
                <button
                  key={d}
                  type="button"
                  onClick={() =>
                    setHolidays((prev) => (prev.includes(idx) ? prev.filter((x) => x !== idx) : [...prev, idx]))
                  }
                  className={`rounded px-2.5 py-1 text-xs font-medium cursor-pointer border ${
                    holidays.includes(idx)
                      ? 'bg-[#6E3481] text-white border-[#6E3481]'
                      : 'bg-white text-[#48235C] border-[#E8DDF0]'
                  }`}
                >
                  {d}
                </button>
              ))}
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setShowCreate(false)}>
              Cancel
            </Button>
            <Button type="submit">Create instructor</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
