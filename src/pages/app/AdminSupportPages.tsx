import React, { useEffect, useState } from 'react';
import { Check, Download, Plus, Upload } from 'lucide-react';
import { apiRequest, downloadProtectedFile } from '../../api';
import { useAuth } from '../../auth/AuthContext';
import { formatDate, formatINR, type SafeUser } from '../../types';
import {
  Button,
  Card,
  EmptyState,
  Input,
  LoadingSkeleton,
  Modal,
  PageHeader,
  Select,
  StatusText,
  Textarea,
  useToast,
} from '../../components/ui/Primitives';

// --- MODULE 13: NOTIFICATIONS ---
export function NotificationsPage() {
  const { refreshMe } = useAuth();
  const { toast } = useToast();
  const [items, setItems] = useState<Array<{ id: string; title: string; message: string; eventType: string; isRead: boolean; createdAt: string }>>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const list = await apiRequest<typeof items>('/notifications');
      setItems(list);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const markRead = async (id: string) => {
    await apiRequest(`/notifications/${id}/read`, { method: 'POST' });
    await load();
    await refreshMe();
  };

  const markAll = async () => {
    await apiRequest('/notifications/read-all', { method: 'POST' });
    toast('All notifications marked as read.', 'success');
    await load();
    await refreshMe();
  };

  if (loading) return <LoadingSkeleton />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Notifications"
        description="In-app event history for registrations, bookings, reminders, payments, RTO updates, and tickets. (No SMS or WhatsApp integration.)"
        actions={<Button variant="secondary" size="sm" onClick={() => void markAll()}><Check className="w-3.5 h-3.5" /> Mark All Read</Button>}
      />
      {items.length === 0 ? (
        <EmptyState title="No notifications yet" description="System events relevant to your role will appear here." />
      ) : (
        <Card className="divide-y divide-slate-100">
          {items.map((n) => (
            <div key={n.id} className={`p-4 flex items-start justify-between gap-4 ${n.isRead ? 'bg-white' : 'bg-blue-50/40'}`}>
              <div>
                <p className={`text-sm ${n.isRead ? 'text-slate-700 font-medium' : 'text-slate-900 font-semibold'}`}>{n.title}</p>
                <p className="text-xs text-slate-600 mt-1">{n.message}</p>
                <p className="text-[11px] text-slate-400 mt-1">{formatDate(n.createdAt)}</p>
              </div>
              {!n.isRead && (
                <Button variant="ghost" size="sm" onClick={() => void markRead(n.id)}>Mark Read</Button>
              )}
            </div>
          ))}
        </Card>
      )}
    </div>
  );
}

// --- MODULE 14: SUPPORT TICKETS ---
export function SupportPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [tickets, setTickets] = useState<Array<{
    id: string;
    ticketNumber: string;
    subject: string;
    category: string;
    description: string;
    submittedByName: string;
    status: string;
    resolutionNotes?: string;
    createdAt: string;
  }>>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [manage, setManage] = useState<(typeof tickets)[0] | null>(null);
  const [form, setForm] = useState({ subject: '', category: 'Scheduling', description: '' });
  const [updateForm, setUpdateForm] = useState({ status: 'In Progress', resolutionNotes: '' });
  const canManage = user?.role === 'OWNER' || user?.role === 'STAFF';

  const load = async () => {
    setLoading(true);
    try {
      const list = await apiRequest<typeof tickets>('/tickets');
      setTickets(list);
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
      await apiRequest('/tickets', { method: 'POST', body: JSON.stringify(form) });
      toast('Support ticket submitted.', 'success');
      setOpen(false);
      setForm({ subject: '', category: 'Scheduling', description: '' });
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Unable to submit ticket.', 'error');
    }
  };

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manage) return;
    try {
      await apiRequest(`/tickets/${manage.id}`, { method: 'PATCH', body: JSON.stringify(updateForm) });
      toast('Ticket updated.', 'success');
      setManage(null);
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Update failed.', 'error');
    }
  };

  if (loading) return <LoadingSkeleton />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Customer Support & Complaints"
        description="Submit and track complaints or support requests."
        actions={<Button onClick={() => setOpen(true)}><Plus className="w-4 h-4" /> Raise Ticket</Button>}
      />
      {tickets.length === 0 ? (
        <EmptyState title="No support tickets" description="Open complaints and support requests appear here." />
      ) : (
        <Card className="overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs font-medium text-slate-500 border-b border-slate-200">
              <tr>
                <th className="py-3 px-4">Ticket</th>
                <th className="py-3 px-4">Subject</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4">Status</th>
                {canManage && <th className="py-3 px-4 text-right">Action</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {tickets.map((t) => (
                <tr key={t.id}>
                  <td className="py-3 px-4 font-mono text-xs">{t.ticketNumber}</td>
                  <td className="py-3 px-4">
                    <p className="font-medium text-slate-900">{t.subject}</p>
                    <p className="text-xs text-slate-500">{t.submittedByName} · {formatDate(t.createdAt)}</p>
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-600">{t.category}</td>
                  <td className="py-3 px-4"><StatusText status={t.status} /></td>
                  {canManage && (
                    <td className="py-3 px-4 text-right">
                      <Button variant="secondary" size="sm" onClick={() => { setManage(t); setUpdateForm({ status: t.status, resolutionNotes: t.resolutionNotes || '' }); }}>Manage</Button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
      <Modal open={open} onClose={() => setOpen(false)} title="Submit Support Ticket">
        <form onSubmit={handleCreate} className="space-y-4">
          <Input label="Subject" required value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} />
          <Select label="Category" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
            {['Scheduling', 'Instructor', 'Vehicle', 'Billing', 'RTO & Documents', 'Other'].map((c) => <option key={c} value={c}>{c}</option>)}
          </Select>
          <Textarea label="Description" required value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" type="button" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit">Submit Ticket</Button>
          </div>
        </form>
      </Modal>
      <Modal open={manage !== null} onClose={() => setManage(null)} title={`Manage ${manage?.ticketNumber || ''}`}>
        {manage && (
          <form onSubmit={handleUpdate} className="space-y-4">
            <p className="text-sm text-slate-700 p-3 bg-slate-50 rounded-lg">{manage.description}</p>
            <Select label="Status" value={updateForm.status} onChange={(e) => setUpdateForm({ ...updateForm, status: e.target.value })}>
              {['Open', 'In Progress', 'Resolved', 'Closed'].map((s) => <option key={s} value={s}>{s}</option>)}
            </Select>
            <Textarea label="Resolution Notes" value={updateForm.resolutionNotes} onChange={(e) => setUpdateForm({ ...updateForm, resolutionNotes: e.target.value })} />
            <div className="flex justify-end gap-2">
              <Button variant="secondary" type="button" onClick={() => setManage(null)}>Cancel</Button>
              <Button type="submit">Save Update</Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}

// --- MODULE 15: COMPLIANCE & EXPIRY ALERTS ---
export function CompliancePage() {
  const { toast } = useToast();
  const [records, setRecords] = useState<Array<{
    id: string;
    category: string;
    title: string;
    referenceNumber: string;
    expiryDate: string;
    alertState: string;
    source: string;
  }>>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ category: 'School Document', title: '', referenceNumber: '', expiryDate: '', notes: '' });

  const load = async () => {
    setLoading(true);
    try {
      const list = await apiRequest<typeof records>('/compliance');
      setRecords(list);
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
      await apiRequest('/compliance', { method: 'POST', body: JSON.stringify(form) });
      toast('Compliance record added.', 'success');
      setOpen(false);
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Unable to save record.', 'error');
    }
  };

  if (loading) return <LoadingSkeleton />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Compliance & Document Expiries"
        description="Visible to Owner and Office Staff only. No automatic compliance emails are sent."
        actions={<Button onClick={() => setOpen(true)}><Plus className="w-4 h-4" /> Add Record</Button>}
      />
      {records.length === 0 ? (
        <EmptyState title="No compliance records" description="Vehicle insurance, PUC, fitness, LL expiries, and manual school documents appear here." />
      ) : (
        <Card className="overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs font-medium text-slate-500 border-b border-slate-200">
              <tr>
                <th className="py-3 px-4">Document</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4">Expiry Date</th>
                <th className="py-3 px-4">Alert</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {records.map((r) => (
                <tr key={r.id}>
                  <td className="py-3 px-4">
                    <p className="font-medium text-slate-900">{r.title}</p>
                    <p className="text-xs font-mono text-slate-500">{r.referenceNumber || r.source}</p>
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-600">{r.category}</td>
                  <td className="py-3 px-4 font-mono text-xs tabular-nums">{formatDate(r.expiryDate)}</td>
                  <td className="py-3 px-4"><StatusText status={r.alertState} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
      <Modal open={open} onClose={() => setOpen(false)} title="Add Compliance Record">
        <form onSubmit={handleCreate} className="space-y-4">
          <Select label="Category" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
            {['School Document', 'Vehicle Insurance', 'PUC', 'Fitness', 'Instructor Qualification', 'Learner Identity', 'Address Proof', 'LL', 'RTO'].map((c) => <option key={c} value={c}>{c}</option>)}
          </Select>
          <Input label="Title" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          <Input label="Reference Number" value={form.referenceNumber} onChange={(e) => setForm({ ...form, referenceNumber: e.target.value })} />
          <Input label="Expiry Date" type="date" required value={form.expiryDate} onChange={(e) => setForm({ ...form, expiryDate: e.target.value })} />
          <Textarea label="Notes" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" type="button" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit">Save</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

// --- OWNER: USERS, STAFF & INSTRUCTORS ---
export function UsersPage() {
  const { toast } = useToast();
  const [users, setUsers] = useState<SafeUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    password: '',
    role: 'STAFF',
    hourlyRate: 300,
    qualifications: '',
    shiftStart: '06:00',
    shiftEnd: '14:00',
  });

  const load = async () => {
    setLoading(true);
    try {
      const list = await apiRequest<SafeUser[]>('/users');
      setUsers(list);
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
      await apiRequest('/users', {
        method: 'POST',
        body: JSON.stringify({ ...form, hourlyRate: Number(form.hourlyRate) }),
      });
      toast('Account created.', 'success');
      setOpen(false);
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Unable to create account.', 'error');
    }
  };

  const toggleActive = async (u: SafeUser) => {
    try {
      await apiRequest(`/users/${u.id}`, { method: 'PATCH', body: JSON.stringify({ isActive: !u.isActive }) });
      toast(`Account ${u.isActive ? 'deactivated' : 'activated'}.`, 'success');
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Update failed.', 'error');
    }
  };

  if (loading) return <LoadingSkeleton />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Staff & Instructors"
        description="Only the Owner can create Staff and Instructor accounts and configure hourly compensation rates."
        actions={<Button onClick={() => setOpen(true)}><Plus className="w-4 h-4" /> Add Staff / Instructor</Button>}
      />
      <Card className="overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs font-medium text-slate-500 border-b border-slate-200">
            <tr>
              <th className="py-3 px-4">User</th>
              <th className="py-3 px-4">Role</th>
              <th className="py-3 px-4">Shift / Rate</th>
              <th className="py-3 px-4">Status</th>
              <th className="py-3 px-4 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {users.map((u) => (
              <tr key={u.id}>
                <td className="py-3 px-4">
                  <p className="font-medium text-slate-900">{u.fullName}</p>
                  <p className="text-xs text-slate-500">{u.email}</p>
                </td>
                <td className="py-3 px-4 text-xs font-medium text-slate-700">{u.role}</td>
                <td className="py-3 px-4 text-xs font-mono text-slate-600">
                  {u.role === 'INSTRUCTOR' ? `${u.shiftStart || '06:00'}–${u.shiftEnd || '14:00'} · ${formatINR(u.hourlyRate || 0)}/h` : '—'}
                </td>
                <td className="py-3 px-4"><StatusText status={u.isActive ? 'Active' : 'Inactive'} /></td>
                <td className="py-3 px-4 text-right">
                  {u.role !== 'OWNER' && (
                    <Button variant="ghost" size="sm" onClick={() => void toggleActive(u)}>
                      {u.isActive ? 'Deactivate' : 'Activate'}
                    </Button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      <Modal open={open} onClose={() => setOpen(false)} title="Create Staff or Instructor Account">
        <form onSubmit={handleCreate} className="space-y-4">
          <Select label="Role" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
            <option value="STAFF">Office Staff</option>
            <option value="INSTRUCTOR">Instructor</option>
            <option value="OWNER">Owner</option>
          </Select>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input label="Full Name" required value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} />
            <Input label="Phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            <Input label="Email" type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            <Input label="Password (min 8 chars)" type="password" required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
          </div>
          {form.role === 'INSTRUCTOR' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <Input label="Hourly Rate (₹)" type="number" value={form.hourlyRate} onChange={(e) => setForm({ ...form, hourlyRate: Number(e.target.value) })} />
              <Input label="Shift Start" type="time" value={form.shiftStart} onChange={(e) => setForm({ ...form, shiftStart: e.target.value })} />
              <Input label="Shift End" type="time" value={form.shiftEnd} onChange={(e) => setForm({ ...form, shiftEnd: e.target.value })} />
            </div>
          )}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" type="button" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit">Create Account</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

// --- MODULE 16: SYSTEM SETTINGS (OWNER ONLY) ---
export function SettingsPage() {
  const { refreshBootstrap } = useAuth();
  const { toast } = useToast();
  const [settings, setSettings] = useState<Record<string, unknown> | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    apiRequest<Record<string, unknown>>('/settings').then(setSettings);
  }, []);

  if (!settings) return <LoadingSkeleton />;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiRequest('/settings', { method: 'PATCH', body: JSON.stringify(settings) });
      toast('System settings saved and logged to audit trail.', 'success');
      await refreshBootstrap();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Unable to save settings.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader title="System Settings" description="Owner-only school configuration, operating hours, GST, invoice numbering, and eligibility rules." />
      <Card className="p-6">
        <form onSubmit={handleSave} className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input label="School Name" value={String(settings.schoolName || '')} onChange={(e) => setSettings({ ...settings, schoolName: e.target.value })} />
            <Input label="Tagline" value={String(settings.tagline || '')} onChange={(e) => setSettings({ ...settings, tagline: e.target.value })} />
            <Input label="Phone" value={String(settings.phone || '')} onChange={(e) => setSettings({ ...settings, phone: e.target.value })} />
            <Input label="Email" type="email" value={String(settings.email || '')} onChange={(e) => setSettings({ ...settings, email: e.target.value })} />
          </div>
          <Input label="Address" value={String(settings.address || '')} onChange={(e) => setSettings({ ...settings, address: e.target.value })} />
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-4 border-t border-slate-100">
            <Input label="Open Hour (0-23)" type="number" value={Number(settings.operatingStartHour ?? 6)} onChange={(e) => setSettings({ ...settings, operatingStartHour: Number(e.target.value) })} />
            <Input label="Close Hour (1-24)" type="number" value={Number(settings.operatingEndHour ?? 20)} onChange={(e) => setSettings({ ...settings, operatingEndHour: Number(e.target.value) })} />
            <Input label="Car Lesson (min)" type="number" value={Number(settings.carLessonMinutes ?? 45)} onChange={(e) => setSettings({ ...settings, carLessonMinutes: Number(e.target.value) })} />
            <Input label="Scooter Lesson (min)" type="number" value={Number(settings.scooterLessonMinutes ?? 30)} onChange={(e) => setSettings({ ...settings, scooterLessonMinutes: Number(e.target.value) })} />
            <Input label="Cancel Window (hrs)" type="number" value={Number(settings.cancellationWindowHours ?? 3)} onChange={(e) => setSettings({ ...settings, cancellationWindowHours: Number(e.target.value) })} />
            <Input label="LL Wait Period (days)" type="number" value={Number(settings.minLlWaitingDays ?? 30)} onChange={(e) => setSettings({ ...settings, minLlWaitingDays: Number(e.target.value) })} />
            <Input label="LL Validity (months)" type="number" value={Number(settings.llValidityMonths ?? 6)} onChange={(e) => setSettings({ ...settings, llValidityMonths: Number(e.target.value) })} />
            <Input label="Expiry Warning (days)" type="number" value={Number(settings.expiryWarningDays ?? 30)} onChange={(e) => setSettings({ ...settings, expiryWarningDays: Number(e.target.value) })} />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-slate-100">
            <label className="flex items-center gap-2 text-sm text-slate-700 pt-6">
              <input type="checkbox" checked={Boolean(settings.gstEnabled)} onChange={(e) => setSettings({ ...settings, gstEnabled: e.target.checked })} />
              Enable GST on school fees
            </label>
            <Input label="GST Rate (%)" type="number" value={Number(settings.gstRatePercent ?? 0)} onChange={(e) => setSettings({ ...settings, gstRatePercent: Number(e.target.value) })} />
            <Input label="Invoice Prefix" value={String(settings.invoicePrefix || 'FG')} onChange={(e) => setSettings({ ...settings, invoicePrefix: e.target.value })} />
          </div>
          <div className="flex justify-end">
            <Button type="submit" disabled={saving}>{saving ? 'Saving...' : 'Save Configuration'}</Button>
          </div>
        </form>
      </Card>
    </div>
  );
}

// --- MODULE 17: DATA IMPORT & EXPORT (OWNER ONLY) ---
export function ImportsPage() {
  const { toast } = useToast();
  const [entityType, setEntityType] = useState<'learners' | 'instructors' | 'vehicles' | 'courses'>('vehicles');
  const [file, setFile] = useState<File | null>(null);
  const [history, setHistory] = useState<Array<{ id: string; entityType: string; fileName: string; importedCount: number; skippedCount: number; errors: string[]; createdAt: string }>>([]);

  const load = async () => {
    const h = await apiRequest<typeof history>('/imports/history');
    setHistory(h);
  };

  useEffect(() => {
    void load();
  }, []);

  const handleImport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) {
      toast('Select a CSV file first.', 'error');
      return;
    }
    try {
      const csvText = await file.text();
      const res = await apiRequest<{ importedCount: number; skippedCount: number }>('/imports', {
        method: 'POST',
        body: JSON.stringify({ entityType, fileName: file.name, csvText }),
      });
      toast(`Imported ${res.importedCount} row(s), skipped ${res.skippedCount}.`, 'success');
      setFile(null);
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Import failed.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Import & Export" description="Owner-only bulk CSV/Excel import with duplicate detection and full data exports." />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="p-6">
          <h2 className="text-sm font-semibold text-slate-900 mb-4">Import CSV Data</h2>
          <form onSubmit={handleImport} className="space-y-4">
            <Select label="Data Type" value={entityType} onChange={(e) => setEntityType(e.target.value as typeof entityType)}>
              <option value="vehicles">Vehicles</option>
              <option value="courses">Courses</option>
              <option value="instructors">Instructors</option>
              <option value="learners">Learners</option>
            </Select>
            <input type="file" accept=".csv" onChange={(e) => setFile(e.target.files?.[0] || null)} className="text-sm w-full" />
            <Button type="submit"><Upload className="w-4 h-4" /> Run Import</Button>
          </form>
        </Card>
        <Card className="p-6 space-y-3">
          <h2 className="text-sm font-semibold text-slate-900">Export CSV / Excel</h2>
          <div className="flex flex-wrap gap-2">
            {['learners', 'instructors', 'vehicles', 'courses', 'payments'].map((ent) => (
              <Button key={ent} variant="secondary" size="sm" onClick={() => void downloadProtectedFile(`/exports/${ent}`, `firstgear-${ent}.csv`)}>
                <Download className="w-3.5 h-3.5" /> Export {ent}
              </Button>
            ))}
          </div>
        </Card>
      </div>
      {history.length > 0 && (
        <Card className="overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs font-medium text-slate-500 border-b border-slate-200">
              <tr>
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4">Type</th>
                <th className="py-3 px-4">File</th>
                <th className="py-3 px-4 text-right">Imported</th>
                <th className="py-3 px-4 text-right">Skipped</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {history.map((h) => (
                <tr key={h.id}>
                  <td className="py-3 px-4 font-mono text-xs">{formatDate(h.createdAt)}</td>
                  <td className="py-3 px-4">{h.entityType}</td>
                  <td className="py-3 px-4 text-xs">{h.fileName}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-emerald-700">{h.importedCount}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-amber-700">{h.skippedCount}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}

// --- MODULE 18: AUDIT LOGS (OWNER ONLY) ---
export function AuditLogsPage() {
  const [logs, setLogs] = useState<Array<{ id: string; userName: string; role: string; action: string; entityType: string; entityId: string; timestamp: string }>>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiRequest<typeof logs>('/audit-logs')
      .then(setLogs)
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingSkeleton />;

  return (
    <div className="space-y-6">
      <PageHeader title="Audit Logs" description="Immutable Owner-only security and activity history. Ordinary users cannot edit or delete logs." />
      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs font-medium text-slate-500 border-b border-slate-200">
              <tr>
                <th className="py-3 px-4">Timestamp</th>
                <th className="py-3 px-4">User / Role</th>
                <th className="py-3 px-4">Action</th>
                <th className="py-3 px-4">Record</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {logs.map((l) => (
                <tr key={l.id}>
                  <td className="py-2.5 px-4 font-mono text-xs tabular-nums whitespace-nowrap">{new Date(l.timestamp).toLocaleString('en-IN')}</td>
                  <td className="py-2.5 px-4 text-xs">{l.userName} · <span className="font-mono text-slate-500">{l.role}</span></td>
                  <td className="py-2.5 px-4 font-mono text-xs text-slate-900">{l.action}</td>
                  <td className="py-2.5 px-4 text-xs text-slate-600">{l.entityType} ({l.entityId.slice(0, 14)})</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

// --- ACCOUNT / PASSWORD PAGE ---
export function AccountPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [form, setForm] = useState({ currentPassword: '', newPassword: '', confirm: '' });

  const handleChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.newPassword !== form.confirm) {
      toast('New passwords do not match.', 'error');
      return;
    }
    try {
      await apiRequest('/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword: form.currentPassword, newPassword: form.newPassword }),
      });
      toast('Password updated.', 'success');
      setForm({ currentPassword: '', newPassword: '', confirm: '' });
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Unable to update password.', 'error');
    }
  };

  return (
    <div className="space-y-6 max-w-xl">
      <PageHeader title="My Account" description={`${user?.fullName} · ${user?.email} (${user?.role})`} />
      <Card className="p-6">
        <form onSubmit={handleChange} className="space-y-4">
          <h2 className="text-sm font-semibold text-slate-900">Change Password</h2>
          <Input label="Current Password" type="password" required value={form.currentPassword} onChange={(e) => setForm({ ...form, currentPassword: e.target.value })} />
          <Input label="New Password (min 8 chars)" type="password" required value={form.newPassword} onChange={(e) => setForm({ ...form, newPassword: e.target.value })} />
          <Input label="Confirm New Password" type="password" required value={form.confirm} onChange={(e) => setForm({ ...form, confirm: e.target.value })} />
          <Button type="submit">Update Password</Button>
        </form>
      </Card>
    </div>
  );
}
