import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { Download, Plus, Printer } from 'lucide-react';
import { apiRequest, downloadProtectedFile } from '../../api';
import { useAuth } from '../../auth/AuthContext';
import { formatDate, formatINR } from '../../types';
import {
  Button,
  Card,
  EmptyState,
  Input,
  LoadingSkeleton,
  MetricTile,
  Modal,
  PageHeader,
  Select,
  StatusText,
  Textarea,
  useToast,
} from '../../components/ui/Primitives';

interface InvoiceItem {
  id: string;
  invoiceNumber: string;
  learnerName: string;
  issueDate: string;
  dueDate: string;
  schoolSubtotal: number;
  governmentFeesTotal: number;
  gstRate: number;
  gstAmount: number;
  totalAmount: number;
  paidAmount: number;
  refundedAmount: number;
  outstandingBalance: number;
  status: string;
  lineItems: Array<{ description: string; category: string; amount: number; taxable: boolean }>;
  payments: Array<{ id: string; amount: number; paymentMethod: string; transactionReference: string; paymentDate: string; verificationStatus: string }>;
}

export function FinancePage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const [invoices, setInvoices] = useState<InvoiceItem[]>([]);
  const [refunds, setRefunds] = useState<Array<{ id: string; invoiceNumber: string; learnerName: string; amount: number; reason: string; status: string }>>([]);
  const [learners, setLearners] = useState<Array<{ id: string; fullName: string }>>([]);
  const [loading, setLoading] = useState(true);

  const [invOpen, setInvOpen] = useState(false);
  const [payTarget, setPayTarget] = useState<InvoiceItem | null>(null);
  const [viewInv, setViewInv] = useState<InvoiceItem | null>(null);
  const [refundTarget, setRefundTarget] = useState<{ paymentId: string; max: number } | null>(null);

  const [invForm, setInvForm] = useState({
    learnerId: '',
    dueDate: new Date().toISOString().slice(0, 10),
    schoolDesc: 'Driving Course Fee',
    schoolAmount: 7500,
    govtFeeAmount: 0,
    notes: '',
  });
  const [payForm, setPayForm] = useState({
    amount: 0,
    paymentMethod: user?.role === 'LEARNER' ? 'Online Gateway' : 'UPI',
    paymentDate: new Date().toISOString().slice(0, 10),
    transactionReference: '',
    notes: '',
  });
  const [refundForm, setRefundForm] = useState({ amount: 0, reason: '' });

  const canManage = user?.role === 'OWNER' || user?.role === 'STAFF';
  const isOwner = user?.role === 'OWNER';

  const load = async () => {
    setLoading(true);
    try {
      const inv = await apiRequest<InvoiceItem[]>('/invoices');
      setInvoices(inv);
      if (canManage) {
        const [r, l] = await Promise.all([
          apiRequest<typeof refunds>('/refunds'),
          apiRequest<typeof learners>('/learners'),
        ]);
        setRefunds(r);
        setLearners(l);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  useEffect(() => {
    const targetId = searchParams.get('invoiceId');
    if (!targetId || loading) return;
    const match = invoices.find((inv) => inv.id === targetId);
    if (!match) return;
    if (match.outstandingBalance > 0) {
      setPayTarget(match);
      setPayForm((prev) => ({
        ...prev,
        amount: match.outstandingBalance,
        paymentMethod: user?.role === 'LEARNER' ? 'Online Gateway' : 'UPI',
        transactionReference: '',
      }));
    } else {
      setViewInv(match);
    }
    const next = new URLSearchParams(searchParams);
    next.delete('invoiceId');
    setSearchParams(next, { replace: true });
  }, [searchParams, loading, invoices, user?.role]);

  const handleCreateInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    const lineItems: Array<{ description: string; category: string; amount: number; taxable: boolean }> = [
      { description: invForm.schoolDesc, category: 'School Fee', amount: Number(invForm.schoolAmount), taxable: true },
    ];
    if (Number(invForm.govtFeeAmount) > 0) {
      lineItems.push({
        description: 'Official Government / RTO Fee (Pass-through)',
        category: 'Government/RTO Fee',
        amount: Number(invForm.govtFeeAmount),
        taxable: false,
      });
    }
    try {
      await apiRequest('/invoices', {
        method: 'POST',
        body: JSON.stringify({
          learnerId: invForm.learnerId,
          dueDate: invForm.dueDate,
          lineItems,
          notes: invForm.notes,
        }),
      });
      toast('Invoice generated with separated school and government fee totals.', 'success');
      setInvOpen(false);
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Unable to generate invoice.', 'error');
    }
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payTarget) return;
    try {
      await apiRequest('/payments', {
        method: 'POST',
        body: JSON.stringify({
          invoiceId: payTarget.id,
          ...payForm,
          amount: Number(payForm.amount),
        }),
      });
      toast('Payment recorded with duplicate reference check.', 'success');
      setPayTarget(null);
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Payment rejected.', 'error');
    }
  };

  const handleVerifyPayment = async (paymentId: string) => {
    try {
      await apiRequest(`/payments/${paymentId}/verify`, { method: 'POST' });
      toast('Payment verified.', 'success');
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Verification failed.', 'error');
    }
  };

  const handleRefundSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!refundTarget) return;
    try {
      await apiRequest('/refunds', {
        method: 'POST',
        body: JSON.stringify({
          paymentId: refundTarget.paymentId,
          amount: Number(refundForm.amount),
          reason: refundForm.reason,
        }),
      });
      toast(isOwner ? 'Refund approved and applied.' : 'Refund request submitted for Owner approval.', 'success');
      setRefundTarget(null);
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Refund failed.', 'error');
    }
  };

  const handleRefundDecision = async (id: string, decision: 'Approved' | 'Rejected') => {
    try {
      await apiRequest(`/refunds/${id}/decide`, { method: 'POST', body: JSON.stringify({ decision }) });
      toast(`Refund ${decision.toLowerCase()}.`, 'success');
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Decision failed.', 'error');
    }
  };

  if (loading) return <LoadingSkeleton />;

  return (
    <div className="space-y-8">
      <PageHeader
        title="Invoices & Payments"
        description="Government/RTO charges are accounted for separately from school revenue. Only the Owner can approve refunds."
        actions={canManage && <Button onClick={() => setInvOpen(true)}><Plus className="w-4 h-4" /> Generate Invoice</Button>}
      />

      {invoices.length === 0 ? (
        <EmptyState title="No invoices yet" description="Generate itemized invoices separating school fees, GST, and RTO pass-through charges." />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs font-medium text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4">Invoice</th>
                  <th className="py-3 px-4">Learner</th>
                  <th className="py-3 px-4 text-right">School</th>
                  <th className="py-3 px-4 text-right">Govt/RTO</th>
                  <th className="py-3 px-4 text-right">Total</th>
                  <th className="py-3 px-4 text-right">Balance</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {invoices.map((inv) => (
                  <tr key={inv.id}>
                    <td className="py-3 px-4 font-mono text-xs">{inv.invoiceNumber}</td>
                    <td className="py-3 px-4 font-medium text-slate-900">{inv.learnerName}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{formatINR(inv.schoolSubtotal)}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600">{formatINR(inv.governmentFeesTotal)}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-medium">{formatINR(inv.totalAmount)}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-red-700">{formatINR(inv.outstandingBalance)}</td>
                    <td className="py-3 px-4"><StatusText status={inv.status} /></td>
                    <td className="py-3 px-4 text-right space-x-1.5 whitespace-nowrap">
                      <Button variant="ghost" size="sm" onClick={() => setViewInv(inv)}>Receipt</Button>
                      {inv.outstandingBalance > 0 && (
                        <Button
                          size="sm"
                          onClick={() => {
                            setPayTarget(inv);
                            setPayForm({ ...payForm, amount: inv.outstandingBalance, transactionReference: '' });
                          }}
                        >
                          {user?.role === 'LEARNER' ? 'Submit Online Ref' : 'Record Payment'}
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {canManage && refunds.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold text-slate-900">Refund Requests</h2>
          <Card className="overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs font-medium text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4">Invoice</th>
                  <th className="py-3 px-4">Learner</th>
                  <th className="py-3 px-4">Reason</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  <th className="py-3 px-4">Status</th>
                  {isOwner && <th className="py-3 px-4 text-right">Decision</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {refunds.map((r) => (
                  <tr key={r.id}>
                    <td className="py-3 px-4 font-mono text-xs">{r.invoiceNumber}</td>
                    <td className="py-3 px-4">{r.learnerName}</td>
                    <td className="py-3 px-4 text-xs text-slate-600">{r.reason}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{formatINR(r.amount)}</td>
                    <td className="py-3 px-4"><StatusText status={r.status} /></td>
                    {isOwner && (
                      <td className="py-3 px-4 text-right space-x-1.5">
                        {r.status === 'Requested' && (
                          <>
                            <Button size="sm" onClick={() => void handleRefundDecision(r.id, 'Approved')}>Approve</Button>
                            <Button variant="ghost" size="sm" onClick={() => void handleRefundDecision(r.id, 'Rejected')}>Reject</Button>
                          </>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </section>
      )}

      {/* Generate Invoice Modal */}
      <Modal open={invOpen} onClose={() => setInvOpen(false)} title="Generate Itemized Invoice">
        <form onSubmit={handleCreateInvoice} className="space-y-4">
          <Select label="Learner" required value={invForm.learnerId} onChange={(e) => setInvForm({ ...invForm, learnerId: e.target.value })}>
            <option value="">Select learner...</option>
            {learners.map((l) => <option key={l.id} value={l.id}>{l.fullName}</option>)}
          </Select>
          <Input label="Due Date" type="date" required value={invForm.dueDate} onChange={(e) => setInvForm({ ...invForm, dueDate: e.target.value })} />
          <Input label="School Fee Description" required value={invForm.schoolDesc} onChange={(e) => setInvForm({ ...invForm, schoolDesc: e.target.value })} />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input label="School Fee Amount (₹)" type="number" required value={invForm.schoolAmount} onChange={(e) => setInvForm({ ...invForm, schoolAmount: Number(e.target.value) })} />
            <Input label="Government / RTO Fee (₹, non-revenue)" type="number" value={invForm.govtFeeAmount} onChange={(e) => setInvForm({ ...invForm, govtFeeAmount: Number(e.target.value) })} />
          </div>
          <Textarea label="Notes" value={invForm.notes} onChange={(e) => setInvForm({ ...invForm, notes: e.target.value })} />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" type="button" onClick={() => setInvOpen(false)}>Cancel</Button>
            <Button type="submit">Create Invoice</Button>
          </div>
        </form>
      </Modal>

      {/* Record Payment Modal */}
      <Modal open={payTarget !== null} onClose={() => setPayTarget(null)} title={`Record Payment: ${payTarget?.invoiceNumber || ''}`}>
        <form onSubmit={handleRecordPayment} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input label="Amount (₹)" type="number" required value={payForm.amount} onChange={(e) => setPayForm({ ...payForm, amount: Number(e.target.value) })} />
            <Select label="Method" value={payForm.paymentMethod} onChange={(e) => setPayForm({ ...payForm, paymentMethod: e.target.value })}>
              {user?.role === 'LEARNER' ? (
                <option value="Online Gateway">Online Gateway</option>
              ) : (
                <>
                  <option value="UPI">UPI</option>
                  <option value="Cash">Cash</option>
                  <option value="Card">Card</option>
                  <option value="Bank Transfer">Bank Transfer</option>
                  <option value="Online Gateway">Online Gateway</option>
                </>
              )}
            </Select>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input label="Payment Date" type="date" required value={payForm.paymentDate} onChange={(e) => setPayForm({ ...payForm, paymentDate: e.target.value })} />
            <Input label="Transaction Reference" required placeholder="Unique receipt / UTR ref" value={payForm.transactionReference} onChange={(e) => setPayForm({ ...payForm, transactionReference: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" type="button" onClick={() => setPayTarget(null)}>Cancel</Button>
            <Button type="submit">Submit Payment</Button>
          </div>
        </form>
      </Modal>

      {/* Receipt Modal */}
      <Modal open={viewInv !== null} onClose={() => setViewInv(null)} title={`Invoice & Receipt: ${viewInv?.invoiceNumber || ''}`} maxWidth="max-w-2xl">
        {viewInv && (
          <div className="space-y-4 text-sm">
            <div className="flex justify-between">
              <div>
                <p className="font-semibold text-slate-900">{viewInv.learnerName}</p>
                <p className="text-xs text-slate-500">Issued {formatDate(viewInv.issueDate)} · Due {formatDate(viewInv.dueDate)}</p>
              </div>
              <Button variant="secondary" size="sm" onClick={() => window.print()} className="no-print">
                <Printer className="w-3.5 h-3.5" /> Print Receipt
              </Button>
            </div>
            <div className="border-t border-b border-slate-200 py-3 space-y-1.5">
              {viewInv.lineItems.map((li, i) => (
                <div key={i} className="flex justify-between">
                  <span>{li.description} <span className="text-xs text-slate-500">({li.category})</span></span>
                  <span className="font-mono tabular-nums">{formatINR(li.amount)}</span>
                </div>
              ))}
            </div>
            <div className="space-y-1 text-right font-mono tabular-nums text-xs">
              <p>School Subtotal: {formatINR(viewInv.schoolSubtotal)}</p>
              <p>Government/RTO Pass-through: {formatINR(viewInv.governmentFeesTotal)}</p>
              <p>GST ({viewInv.gstRate}%): {formatINR(viewInv.gstAmount)}</p>
              <p className="text-sm font-semibold text-slate-900">Total: {formatINR(viewInv.totalAmount)}</p>
              <p className="text-emerald-700">Paid: {formatINR(viewInv.paidAmount)}</p>
              <p className="text-red-700">Outstanding: {formatINR(viewInv.outstandingBalance)}</p>
            </div>
            {viewInv.payments.length > 0 && (
              <div className="pt-3 border-t border-slate-200 space-y-2">
                <p className="text-xs font-semibold text-slate-700">Payment History</p>
                {viewInv.payments.map((p) => (
                  <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 text-xs p-2.5 bg-slate-50 rounded-lg">
                    <span>{formatDate(p.paymentDate)} · {p.paymentMethod} · <span className="font-mono">{p.transactionReference}</span> · <StatusText status={p.verificationStatus} /></span>
                    <div className="flex items-center gap-2">
                      <span className="font-mono tabular-nums font-semibold">{formatINR(p.amount)}</span>
                      {canManage && p.verificationStatus === 'Pending Verification' && (
                        <Button size="sm" onClick={() => void handleVerifyPayment(p.id)}>Verify</Button>
                      )}
                      {canManage && p.verificationStatus === 'Verified' && (
                        <Button variant="ghost" size="sm" onClick={() => { setRefundTarget({ paymentId: p.id, max: p.amount }); setRefundForm({ amount: p.amount, reason: '' }); }}>
                          Refund
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Refund Modal */}
      <Modal open={refundTarget !== null} onClose={() => setRefundTarget(null)} title={isOwner ? 'Process Refund' : 'Request Refund Approval'}>
        <form onSubmit={handleRefundSubmit} className="space-y-4">
          <Input label={`Refund Amount (max ₹${refundTarget?.max || 0})`} type="number" required value={refundForm.amount} onChange={(e) => setRefundForm({ ...refundForm, amount: Number(e.target.value) })} />
          <Textarea label="Reason" required value={refundForm.reason} onChange={(e) => setRefundForm({ ...refundForm, reason: e.target.value })} />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" type="button" onClick={() => setRefundTarget(null)}>Cancel</Button>
            <Button type="submit">{isOwner ? 'Approve Refund' : 'Submit to Owner'}</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

// --- MODULE 11: INSTRUCTOR PAYOUTS ---
export function PayoutsPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [payouts, setPayouts] = useState<Array<{
    id: string;
    instructorName: string;
    periodStart: string;
    periodEnd: string;
    completedHours: number;
    hourlyRate: number;
    grossAmount: number;
    adjustmentAmount: number;
    netAmount: number;
    status: string;
    reference?: string;
  }>>([]);
  const [instructors, setInstructors] = useState<Array<{ id: string; fullName: string; hourlyRate?: number }>>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    instructorId: '',
    periodStart: new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().slice(0, 10),
    periodEnd: new Date().toISOString().slice(0, 10),
    adjustmentAmount: 0,
    adjustmentNote: '',
  });
  const isOwner = user?.role === 'OWNER';

  const load = async () => {
    setLoading(true);
    try {
      const p = await apiRequest<typeof payouts>('/payouts');
      setPayouts(p);
      if (isOwner) {
        const i = await apiRequest<typeof instructors>('/users?role=INSTRUCTOR');
        setInstructors(i);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleCalculate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/payouts/calculate', { method: 'POST', body: JSON.stringify(form) });
      toast('Payout calculated from completed teaching hours.', 'success');
      setOpen(false);
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Calculation failed.', 'error');
    }
  };

  const handleAuthorize = async (id: string, markPaid: boolean) => {
    try {
      await apiRequest(`/payouts/${id}/authorize`, { method: 'POST', body: JSON.stringify({ markPaid }) });
      toast(markPaid ? 'Payout marked Paid.' : 'Payout authorized.', 'success');
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Authorization failed.', 'error');
    }
  };

  if (loading) return <LoadingSkeleton />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Instructor Payouts"
        description="Hourly compensation calculated strictly from completed teaching hours. Only the Owner authorizes payouts."
        actions={isOwner && <Button onClick={() => setOpen(true)}><Plus className="w-4 h-4" /> Calculate Payout</Button>}
      />
      {payouts.length === 0 ? (
        <EmptyState title="No payouts generated" description="Calculate instructor payouts for any date period based on completed lessons." />
      ) : (
        <Card className="overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs font-medium text-slate-500 border-b border-slate-200">
              <tr>
                <th className="py-3 px-4">Instructor</th>
                <th className="py-3 px-4">Period</th>
                <th className="py-3 px-4 text-right">Hours</th>
                <th className="py-3 px-4 text-right">Rate</th>
                <th className="py-3 px-4 text-right">Net Payable</th>
                <th className="py-3 px-4">Status</th>
                {isOwner && <th className="py-3 px-4 text-right">Action</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {payouts.map((p) => (
                <tr key={p.id}>
                  <td className="py-3 px-4 font-medium text-slate-900">{p.instructorName}</td>
                  <td className="py-3 px-4 font-mono text-xs">{formatDate(p.periodStart)} – {formatDate(p.periodEnd)}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">{p.completedHours}h</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">{formatINR(p.hourlyRate)}/h</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold">{formatINR(p.netAmount)}</td>
                  <td className="py-3 px-4"><StatusText status={p.status} /></td>
                  {isOwner && (
                    <td className="py-3 px-4 text-right space-x-2">
                      {p.status === 'Draft' && <Button size="sm" onClick={() => void handleAuthorize(p.id, false)}>Authorize</Button>}
                      {p.status === 'Authorized' && <Button variant="secondary" size="sm" onClick={() => void handleAuthorize(p.id, true)}>Mark Paid</Button>}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
      <Modal open={open} onClose={() => setOpen(false)} title="Calculate Instructor Payout">
        <form onSubmit={handleCalculate} className="space-y-4">
          <Select label="Instructor" required value={form.instructorId} onChange={(e) => setForm({ ...form, instructorId: e.target.value })}>
            <option value="">Select instructor...</option>
            {instructors.map((i) => <option key={i.id} value={i.id}>{i.fullName} ({formatINR(i.hourlyRate || 0)}/hr)</option>)}
          </Select>
          <div className="grid grid-cols-2 gap-4">
            <Input label="Period Start" type="date" required value={form.periodStart} onChange={(e) => setForm({ ...form, periodStart: e.target.value })} />
            <Input label="Period End" type="date" required value={form.periodEnd} onChange={(e) => setForm({ ...form, periodEnd: e.target.value })} />
          </div>
          <Input label="Adjustment (₹, +/-)" type="number" value={form.adjustmentAmount} onChange={(e) => setForm({ ...form, adjustmentAmount: Number(e.target.value) })} />
          <Input label="Adjustment Note" value={form.adjustmentNote} onChange={(e) => setForm({ ...form, adjustmentNote: e.target.value })} />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" type="button" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit">Generate Draft</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

// --- MODULE 12: OWNER-ONLY REPORTS & ANALYTICS ---
const CHART_COLORS = ['#1d4ed8', '#0f172a', '#0284c7', '#475569', '#64748b'];

export function ReportsPage() {
  const { toast } = useToast();
  const [from, setFrom] = useState('2025-01-01');
  const [to, setTo] = useState(new Date().toISOString().slice(0, 10));
  const [report, setReport] = useState<{
    summary: Record<string, number>;
    revenueByDate: Array<{ date: string; schoolRevenue: number; governmentFees: number }>;
    revenueByCourse: Array<{ course: string; amount: number }>;
    paymentMethods: Array<{ method: string; amount: number }>;
    instructorHours: Array<{ instructorName: string; hours: number; hourlyRate: number; payouts: number }>;
  } | null>(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<NonNullable<typeof report>>(`/reports/analytics?from=${from}&to=${to}`);
      setReport(res);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Unable to load reports.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  if (loading || !report) return <LoadingSkeleton rows={6} />;
  const s = report.summary;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reports & Analytics"
        description="Owner-only business, financial, fleet, enquiry, and instructor utilization analytics."
        actions={
          <>
            <Button variant="secondary" size="sm" onClick={() => void downloadProtectedFile('/exports/payments', 'firstgear-payments.csv')} className="no-print">
              <Download className="w-3.5 h-3.5" /> Export Excel/CSV
            </Button>
            <Button variant="secondary" size="sm" onClick={() => window.print()} className="no-print">
              <Printer className="w-3.5 h-3.5" /> Print / PDF
            </Button>
          </>
        }
      />

      <div className="flex flex-wrap items-end gap-3 no-print">
        <Input label="From" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        <Input label="To" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        <Button onClick={() => void load()}>Apply Date Range</Button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricTile label="Net School Revenue" value={formatINR(s.netSchoolRevenue)} subtext={`Govt/RTO collected: ${formatINR(s.governmentFeesCollected)}`} />
        <MetricTile label="Outstanding Fees" value={formatINR(s.outstandingFees)} />
        <MetricTile label="Vehicle Expenses" value={formatINR(s.totalVehicleExpenses)} subtext={`Fuel: ${formatINR(s.fuelExpenses)} · Service: ${formatINR(s.maintenanceExpenses)}`} />
        <MetricTile label="Instructor Payouts" value={formatINR(s.totalPayoutsAuthorized)} />
        <MetricTile label="Enquiry Conversion" value={`${s.enquiryConversionRate}%`} subtext={`${s.convertedEnquiries}/${s.totalEnquiries} enquiries`} />
        <MetricTile label="Course Completion" value={`${s.completionRate}%`} subtext={`${s.completedEnrollments}/${s.totalEnrollments} enrollments`} />
        <MetricTile label="First-Attempt Pass Rate" value={`${s.firstAttemptPassRate}%`} />
        <MetricTile label="Total Refunded" value={formatINR(s.totalRefunded)} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="p-6">
          <h2 className="text-sm font-semibold text-slate-900 mb-4">Revenue by Course (School Portion)</h2>
          {report.revenueByCourse.length === 0 ? (
            <p className="text-sm text-slate-500 py-12 text-center">No verified revenue records in selected range.</p>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={report.revenueByCourse}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="course" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Bar dataKey="amount" fill="#1d4ed8" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>

        <Card className="p-6">
          <h2 className="text-sm font-semibold text-slate-900 mb-4">Payment Method Breakdown</h2>
          {report.paymentMethods.length === 0 ? (
            <p className="text-sm text-slate-500 py-12 text-center">No payment records in selected range.</p>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={report.paymentMethods} dataKey="amount" nameKey="method" cx="50%" cy="50%" outerRadius={85} label>
                    {report.paymentMethods.map((_, idx) => (
                      <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
