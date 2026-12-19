import React, { useEffect, useState } from 'react';
import { Plus, Search } from 'lucide-react';
import { apiRequest } from '../../api';
import { useAuth } from '../../auth/AuthContext';
import { formatDate, formatINR } from '../../types';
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

interface EnquiryRecord {
  id: string;
  name: string;
  phone: string;
  email?: string;
  dob?: string;
  preferredVehicle: 'TWO_WHEELER' | 'CAR' | 'BOTH';
  courseId?: string;
  llStatus: string;
  preferredTiming?: string;
  pickupLocation?: string;
  source: string;
  notes?: string;
  status: string;
  followUpDate?: string;
  followUpRemark?: string;
  convertedLearnerId?: string;
  history: Array<{ at: string; byName: string; note: string }>;
  createdAt: string;
}

const STATUSES = [
  'New',
  'Contacted',
  'Trial Scheduled',
  'Trial Completed',
  'Converted to Enrollment',
  'Lost / Not Interested',
];

export function EnquiriesPage() {
  const { bootstrap } = useAuth();
  const { toast } = useToast();
  const [items, setItems] = useState<EnquiryRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [q, setQ] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [followUpTab, setFollowUpTab] = useState<'all' | 'pending' | 'overdue'>('all');

  const [createOpen, setCreateOpen] = useState(false);
  const [selected, setSelected] = useState<EnquiryRecord | null>(null);
  const [convertTarget, setConvertTarget] = useState<EnquiryRecord | null>(null);

  const [newForm, setNewForm] = useState({
    name: '',
    phone: '',
    email: '',
    dob: '',
    preferredVehicle: 'CAR',
    courseId: '',
    llStatus: 'None',
    preferredTiming: '',
    pickupLocation: '',
    source: 'Walk-in',
    followUpDate: '',
    followUpRemark: '',
    notes: '',
  });

  const [updateForm, setUpdateForm] = useState({
    status: 'New',
    followUpDate: '',
    followUpRemark: '',
    historyNote: '',
  });

  const [convertForm, setConvertForm] = useState({
    email: '',
    tempPassword: '',
    dob: '',
    address: '',
    emergencyContactName: '',
    emergencyContactPhone: '',
    courseId: '',
  });

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (q) params.set('q', q);
      if (statusFilter) params.set('status', statusFilter);
      if (followUpTab !== 'all') params.set('followUp', followUpTab);
      const data = await apiRequest<EnquiryRecord[]>(`/enquiries?${params.toString()}`);
      setItems(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load enquiries.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [statusFilter, followUpTab]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/enquiries', { method: 'POST', body: JSON.stringify(newForm) });
      toast('Enquiry created.', 'success');
      setCreateOpen(false);
      setNewForm({ name: '', phone: '', email: '', dob: '', preferredVehicle: 'CAR', courseId: '', llStatus: 'None', preferredTiming: '', pickupLocation: '', source: 'Walk-in', followUpDate: '', followUpRemark: '', notes: '' });
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to create enquiry.', 'error');
    }
  };

  const openManage = (e: EnquiryRecord) => {
    setSelected(e);
    setUpdateForm({
      status: e.status,
      followUpDate: e.followUpDate || '',
      followUpRemark: e.followUpRemark || '',
      historyNote: '',
    });
  };

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    try {
      await apiRequest(`/enquiries/${selected.id}`, {
        method: 'PATCH',
        body: JSON.stringify(updateForm),
      });
      toast('Enquiry updated. (No automated message sent.)', 'success');
      setSelected(null);
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Update failed.', 'error');
    }
  };

  const openConvert = (enq: EnquiryRecord) => {
    setConvertTarget(enq);
    setConvertForm({
      email: enq.email || '',
      tempPassword: '',
      dob: enq.dob || '',
      address: enq.pickupLocation || '',
      emergencyContactName: '',
      emergencyContactPhone: enq.phone,
      courseId: enq.courseId || bootstrap?.courses[0]?.id || '',
    });
  };

  const handleConvert = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!convertTarget) return;
    try {
      await apiRequest(`/enquiries/${convertTarget.id}/convert`, {
        method: 'POST',
        body: JSON.stringify(convertForm),
      });
      toast('Enquiry converted directly to learner account and enrollment.', 'success');
      setConvertTarget(null);
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Conversion failed.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Enquiries & CRM"
        description="Track leads from website, phone, walk-ins, WhatsApp, and referrals. Follow-ups are strictly manual."
        actions={
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="w-4 h-4" />
            New Enquiry
          </Button>
        }
      />

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg self-start">
          {([['all', 'All'], ['pending', 'Pending Follow-ups'], ['overdue', 'Overdue Follow-ups']] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFollowUpTab(key)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
                followUpTab === key ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Search name, phone..."
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') void load(); }}
              className="pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
          >
            <option value="">All Statuses</option>
            {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
          <Button variant="secondary" size="sm" onClick={() => void load()}>Filter</Button>
        </div>
      </div>

      {error && <ErrorBanner message={error} />}

      {loading ? (
        <LoadingSkeleton />
      ) : items.length === 0 ? (
        <EmptyState
          title="No enquiries found"
          description="Capture walk-in, phone, or referral enquiries here. Website submissions also appear automatically."
          action={<Button onClick={() => setCreateOpen(true)}>Add First Enquiry</Button>}
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs font-medium text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4">Prospect</th>
                  <th className="py-3 px-4">Source</th>
                  <th className="py-3 px-4">Vehicle / LL</th>
                  <th className="py-3 px-4">Follow-up</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((enq) => (
                  <tr key={enq.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4">
                      <p className="font-medium text-slate-900">{enq.name}</p>
                      <p className="text-xs text-slate-500 tabular-nums">{enq.phone}{enq.email ? ` · ${enq.email}` : ''}</p>
                    </td>
                    <td className="py-3 px-4 text-slate-600">{enq.source}</td>
                    <td className="py-3 px-4 text-slate-600 text-xs">
                      {enq.preferredVehicle === 'TWO_WHEELER' ? 'Two-Wheeler' : 'Car'} · LL: {enq.llStatus}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 tabular-nums">
                      {enq.followUpDate ? formatDate(enq.followUpDate) : 'Not set'}
                      {enq.followUpRemark && <p className="text-slate-400 truncate max-w-[180px]">{enq.followUpRemark}</p>}
                    </td>
                    <td className="py-3 px-4"><StatusText status={enq.status} /></td>
                    <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                      <Button variant="ghost" size="sm" onClick={() => openManage(enq)}>Update</Button>
                      {!enq.convertedLearnerId && enq.status !== 'Lost / Not Interested' && (
                        <Button variant="secondary" size="sm" onClick={() => openConvert(enq)}>Convert</Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* New Enquiry Modal */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Capture Enquiry" maxWidth="max-w-2xl">
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input label="Full Name" required value={newForm.name} onChange={(e) => setNewForm({ ...newForm, name: e.target.value })} />
            <Input label="Phone" required value={newForm.phone} onChange={(e) => setNewForm({ ...newForm, phone: e.target.value })} />
            <Input label="Email" type="email" value={newForm.email} onChange={(e) => setNewForm({ ...newForm, email: e.target.value })} />
            <Input label="Date of Birth" type="date" value={newForm.dob} onChange={(e) => setNewForm({ ...newForm, dob: e.target.value })} />
            <Select label="Source" value={newForm.source} onChange={(e) => setNewForm({ ...newForm, source: e.target.value })}>
              {['Website', 'Phone', 'Walk-in', 'WhatsApp', 'Referral', 'Other'].map((s) => <option key={s} value={s}>{s}</option>)}
            </Select>
            <Select label="Preferred Vehicle" value={newForm.preferredVehicle} onChange={(e) => setNewForm({ ...newForm, preferredVehicle: e.target.value })}>
              <option value="CAR">Car</option>
              <option value="TWO_WHEELER">Two-Wheeler</option>
              <option value="BOTH">Both</option>
            </Select>
            <Select label="Course Interest" value={newForm.courseId} onChange={(e) => setNewForm({ ...newForm, courseId: e.target.value })}>
              <option value="">Select later</option>
              {(bootstrap?.courses || []).map((c) => <option key={c.id} value={c.id}>{c.name} ({formatINR(c.price)})</option>)}
            </Select>
            <Select label="LL Status" value={newForm.llStatus} onChange={(e) => setNewForm({ ...newForm, llStatus: e.target.value })}>
              <option value="None">None</option>
              <option value="Applied">Applied</option>
              <option value="Active">Active</option>
              <option value="Expired">Expired</option>
            </Select>
            <Input label="Follow-up Date (manual)" type="date" value={newForm.followUpDate} onChange={(e) => setNewForm({ ...newForm, followUpDate: e.target.value })} />
            <Input label="Preferred Timing" value={newForm.preferredTiming} onChange={(e) => setNewForm({ ...newForm, preferredTiming: e.target.value })} />
          </div>
          <Input label="Pickup Location" value={newForm.pickupLocation} onChange={(e) => setNewForm({ ...newForm, pickupLocation: e.target.value })} />
          <Textarea label="Follow-up Remark / Notes" value={newForm.followUpRemark} onChange={(e) => setNewForm({ ...newForm, followUpRemark: e.target.value })} />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" type="button" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button type="submit">Save Enquiry</Button>
          </div>
        </form>
      </Modal>

      {/* Update & History Modal */}
      <Modal open={selected !== null} onClose={() => setSelected(null)} title={`Update Enquiry: ${selected?.name || ''}`}>
        {selected && (
          <form onSubmit={handleUpdate} className="space-y-4">
            <Select label="Status" value={updateForm.status} onChange={(e) => setUpdateForm({ ...updateForm, status: e.target.value })}>
              {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
            </Select>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input label="Manual Follow-up Date" type="date" value={updateForm.followUpDate} onChange={(e) => setUpdateForm({ ...updateForm, followUpDate: e.target.value })} />
              <Input label="Follow-up Remark" value={updateForm.followUpRemark} onChange={(e) => setUpdateForm({ ...updateForm, followUpRemark: e.target.value })} />
            </div>
            <Textarea label="Activity History Note" value={updateForm.historyNote} onChange={(e) => setUpdateForm({ ...updateForm, historyNote: e.target.value })} />
            <div className="pt-3 border-t border-slate-200">
              <p className="text-xs font-semibold text-slate-700 mb-2">History</p>
              <div className="space-y-2 max-h-40 overflow-y-auto text-xs">
                {selected.history.map((h, i) => (
                  <div key={i} className="p-2.5 bg-slate-50 rounded-lg border border-slate-100">
                    <p className="text-slate-900">{h.note}</p>
                    <p className="text-slate-500 mt-0.5">{h.byName} · {formatDate(h.at)}</p>
                  </div>
                ))}
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" type="button" onClick={() => setSelected(null)}>Close</Button>
              <Button type="submit">Save Update</Button>
            </div>
          </form>
        )}
      </Modal>

      {/* Convert Enquiry Modal */}
      <Modal open={convertTarget !== null} onClose={() => setConvertTarget(null)} title={`Convert Enquiry to Enrollment: ${convertTarget?.name || ''}`}>
        {convertTarget && (
          <form onSubmit={handleConvert} className="space-y-4">
            <p className="text-xs text-slate-600">
              Name ({convertTarget.name}), phone ({convertTarget.phone}), pickup location, and source enquiry history are transferred automatically without re-entry.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input label="Learner Email" type="email" required value={convertForm.email} onChange={(e) => setConvertForm({ ...convertForm, email: e.target.value })} />
              <Input label="Temporary Password (min 8 chars)" type="password" required value={convertForm.tempPassword} onChange={(e) => setConvertForm({ ...convertForm, tempPassword: e.target.value })} />
              <Input label="Date of Birth" type="date" required value={convertForm.dob} onChange={(e) => setConvertForm({ ...convertForm, dob: e.target.value })} />
              <Select label="Course Package" required value={convertForm.courseId} onChange={(e) => setConvertForm({ ...convertForm, courseId: e.target.value })}>
                {(bootstrap?.courses || []).map((c) => <option key={c.id} value={c.id}>{c.name} ({formatINR(c.price)})</option>)}
              </Select>
              <Input label="Emergency Contact Name" required value={convertForm.emergencyContactName} onChange={(e) => setConvertForm({ ...convertForm, emergencyContactName: e.target.value })} />
              <Input label="Emergency Contact Phone" required value={convertForm.emergencyContactPhone} onChange={(e) => setConvertForm({ ...convertForm, emergencyContactPhone: e.target.value })} />
            </div>
            <Input label="Address" required value={convertForm.address} onChange={(e) => setConvertForm({ ...convertForm, address: e.target.value })} />
            <div className="flex justify-end gap-2">
              <Button variant="secondary" type="button" onClick={() => setConvertTarget(null)}>Cancel</Button>
              <Button type="submit">Convert to Learner & Enroll</Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
