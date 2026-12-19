import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Download, Plus, Upload, CheckCircle2 } from 'lucide-react';
import { apiRequest, downloadProtectedFile, readFileAsBase64 } from '../../api';
import { useAuth } from '../../auth/AuthContext';
import { formatDate, formatINR, type Course } from '../../types';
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

interface EnrichedLearner {
  id: string;
  userId: string;
  fullName: string;
  email: string;
  phone: string;
  dob: string;
  address: string;
  emergencyContactName: string;
  emergencyContactPhone: string;
  llNumber?: string;
  llIssueDate?: string;
  llExpiryDate?: string;
  registrationStatus: 'Pending' | 'Approved' | 'Rejected';
  rejectionReason?: string;
  eligibilityApproved: boolean;
  agreementAcceptedAt?: string;
  preferredVehicle?: string;
  eligibility: { age: number | null; eligible: boolean; warnings: string[] };
  documentsCount: number;
  verifiedDocsCount: number;
}

interface DocRecord {
  id: string;
  ownerType: string;
  ownerId: string;
  docType: string;
  fileName: string;
  verificationStatus: string;
  verificationNote?: string;
  expiryDate?: string;
  createdAt: string;
}

export function LearnersPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [learners, setLearners] = useState<EnrichedLearner[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [q, setQ] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const [reviewTarget, setReviewTarget] = useState<EnrichedLearner | null>(null);
  const [docsTarget, setDocsTarget] = useState<EnrichedLearner | null>(null);
  const [docs, setDocs] = useState<DocRecord[]>([]);
  const [reviewForm, setReviewForm] = useState({
    registrationStatus: 'Approved',
    rejectionReason: '',
    eligibilityApproved: true,
    eligibilityNotes: '',
    llNumber: '',
  });
  const [uploadForm, setUploadForm] = useState<{ docType: string; expiryDate: string; file: File | null }>({
    docType: 'Identity Proof',
    expiryDate: '',
    file: null,
  });

  const canManage = user?.role === 'OWNER' || user?.role === 'STAFF';

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (q) params.set('q', q);
      if (statusFilter) params.set('status', statusFilter);
      const data = await apiRequest<EnrichedLearner[]>(`/learners?${params.toString()}`);
      setLearners(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load learners.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [statusFilter]);

  const openReview = (lp: EnrichedLearner) => {
    setReviewTarget(lp);
    setReviewForm({
      registrationStatus: lp.registrationStatus,
      rejectionReason: lp.rejectionReason || '',
      eligibilityApproved:
        lp.eligibilityApproved || (lp.registrationStatus === 'Approved' && lp.eligibility.eligible),
      eligibilityNotes: '',
      llNumber: lp.llNumber || '',
    });
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewTarget) return;
    try {
      await apiRequest(`/learners/${reviewTarget.id}/review`, {
        method: 'PATCH',
        body: JSON.stringify(reviewForm),
      });
      toast('Learner registration review saved.', 'success');
      setReviewTarget(null);
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Review failed.', 'error');
    }
  };

  const openDocs = async (lp: EnrichedLearner) => {
    setDocsTarget(lp);
    try {
      const list = await apiRequest<DocRecord[]>(`/documents?ownerType=learner&ownerId=${lp.id}`);
      setDocs(list);
    } catch {
      setDocs([]);
    }
  };

  const handleUploadDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!docsTarget || !uploadForm.file) {
      toast('Choose a PDF, JPG, or PNG file first.', 'error');
      return;
    }
    try {
      const base64Data = await readFileAsBase64(uploadForm.file);
      await apiRequest('/documents', {
        method: 'POST',
        body: JSON.stringify({
          ownerType: 'learner',
          ownerId: docsTarget.id,
          docType: uploadForm.docType,
          fileName: uploadForm.file.name,
          mimeType: uploadForm.file.type || 'application/pdf',
          base64Data,
          expiryDate: uploadForm.expiryDate || undefined,
        }),
      });
      toast('Document uploaded securely.', 'success');
      setUploadForm({ docType: 'Identity Proof', expiryDate: '', file: null });
      await openDocs(docsTarget);
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Upload failed.', 'error');
    }
  };

  const handleVerifyDoc = async (docId: string, status: 'Verified' | 'Rejected') => {
    try {
      await apiRequest(`/documents/${docId}/verify`, {
        method: 'PATCH',
        body: JSON.stringify({ verificationStatus: status }),
      });
      toast(`Document marked ${status}.`, 'success');
      if (docsTarget) await openDocs(docsTarget);
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to verify document.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Learners & Admissions"
        description="Searchable learner profiles, age eligibility checks, registration approval, and protected document verification."
      />

      <div className="flex flex-wrap items-center gap-2">
        <input
          type="text"
          placeholder="Search name, phone, email, LL..."
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') void load(); }}
          className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white w-72"
        />
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
        >
          <option value="">All Statuses</option>
          <option value="Pending">Pending</option>
          <option value="Approved">Approved</option>
          <option value="Rejected">Rejected</option>
        </select>
        <Button variant="secondary" size="sm" onClick={() => void load()}>Search</Button>
      </div>

      {error && <ErrorBanner message={error} />}

      {loading ? (
        <LoadingSkeleton />
      ) : learners.length === 0 ? (
        <EmptyState
          title="No learner profiles yet"
          description="Learners appear here once they self-register through the public website or when an enquiry is converted."
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs font-medium text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4">Learner</th>
                  <th className="py-3 px-4">Age & Eligibility</th>
                  <th className="py-3 px-4">LL Number</th>
                  <th className="py-3 px-4">Docs</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {learners.map((lp) => (
                  <tr key={lp.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4">
                      <p className="font-medium text-slate-900">{lp.fullName}</p>
                      <p className="text-xs text-slate-500">{lp.phone} · {lp.email}</p>
                    </td>
                    <td className="py-3 px-4 text-xs">
                      <span className="font-mono tabular-nums">{lp.eligibility.age ?? '—'} yrs</span>
                      {' · '}
                      <StatusText
                        status={
                          lp.eligibilityApproved || (lp.registrationStatus === 'Approved' && lp.eligibility.eligible)
                            ? 'Approved'
                            : lp.eligibility.eligible
                              ? 'Pending'
                              : 'Needs Improvement'
                        }
                      />
                      {lp.eligibility.warnings.length > 0 && (
                        <p className="text-amber-700 mt-0.5 max-w-[220px]">{lp.eligibility.warnings[0]}</p>
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs font-mono text-slate-700">{lp.llNumber || 'Not added'}</td>
                    <td className="py-3 px-4 text-xs tabular-nums text-slate-600">{lp.verifiedDocsCount}/{lp.documentsCount} verified</td>
                    <td className="py-3 px-4">
                      <StatusText status={lp.registrationStatus} />
                      {lp.rejectionReason && <p className="text-xs text-red-600 mt-0.5 max-w-[160px] truncate">{lp.rejectionReason}</p>}
                    </td>
                    <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                      <Button variant="ghost" size="sm" onClick={() => void openDocs(lp)}>Documents</Button>
                      {canManage && <Button variant="secondary" size="sm" onClick={() => openReview(lp)}>Review</Button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Review Modal */}
      <Modal open={reviewTarget !== null} onClose={() => setReviewTarget(null)} title={`Review Registration: ${reviewTarget?.fullName || ''}`}>
        {reviewTarget && (
          <form onSubmit={handleReviewSubmit} className="space-y-4">
            {reviewTarget.eligibility.warnings.length > 0 && (
              <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-1">
                {reviewTarget.eligibility.warnings.map((w, i) => <p key={i}>{w}</p>)}
              </div>
            )}
            <Select
              label="Registration Status"
              value={reviewForm.registrationStatus}
              onChange={(e) => {
                const nextStatus = e.target.value as 'Pending' | 'Approved' | 'Rejected';
                setReviewForm({
                  ...reviewForm,
                  registrationStatus: nextStatus,
                  eligibilityApproved:
                    nextStatus === 'Approved' && reviewTarget.eligibility.eligible
                      ? true
                      : reviewForm.eligibilityApproved,
                });
              }}
            >
              <option value="Pending">Pending</option>
              <option value="Approved">Approved</option>
              <option value="Rejected">Rejected</option>
            </Select>
            {reviewForm.registrationStatus === 'Rejected' && (
              <Textarea label="Rejection Reason" required value={reviewForm.rejectionReason} onChange={(e) => setReviewForm({ ...reviewForm, rejectionReason: e.target.value })} />
            )}
            <Input label="Learner’s Licence Number" value={reviewForm.llNumber} onChange={(e) => setReviewForm({ ...reviewForm, llNumber: e.target.value })} />
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={reviewForm.eligibilityApproved}
                onChange={(e) => setReviewForm({ ...reviewForm, eligibilityApproved: e.target.checked })}
              />
              Age & identity documents verified for eligibility
            </label>
            <Textarea label="Verification Notes" value={reviewForm.eligibilityNotes} onChange={(e) => setReviewForm({ ...reviewForm, eligibilityNotes: e.target.value })} />
            <div className="flex justify-end gap-2">
              <Button variant="secondary" type="button" onClick={() => setReviewTarget(null)}>Cancel</Button>
              <Button type="submit">Save Decision</Button>
            </div>
          </form>
        )}
      </Modal>

      {/* Documents Modal */}
      <Modal open={docsTarget !== null} onClose={() => setDocsTarget(null)} title={`Documents: ${docsTarget?.fullName || ''}`} maxWidth="max-w-2xl">
        {docsTarget && (
          <div className="space-y-5">
            {canManage && (
              <form onSubmit={handleUploadDoc} className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-3">
                <p className="text-xs font-semibold text-slate-800">Upload Protected Document (PDF / JPG / PNG, max 5 MB)</p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <Select label="Document Type" value={uploadForm.docType} onChange={(e) => setUploadForm({ ...uploadForm, docType: e.target.value })}>
                    <option value="Identity Proof">Identity Proof</option>
                    <option value="Address Proof">Address Proof</option>
                    <option value="Photograph">Photograph</option>
                    <option value="Learner Licence">Learner Licence</option>
                    <option value="Enrollment Agreement">Enrollment Agreement</option>
                  </Select>
                  <Input label="Expiry Date (optional)" type="date" value={uploadForm.expiryDate} onChange={(e) => setUploadForm({ ...uploadForm, expiryDate: e.target.value })} />
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-slate-700">File</label>
                    <input
                      type="file"
                      accept=".pdf,.jpg,.jpeg,.png"
                      onChange={(e) => setUploadForm({ ...uploadForm, file: e.target.files?.[0] || null })}
                      className="text-xs w-full"
                    />
                  </div>
                </div>
                <Button type="submit" size="sm">
                  <Upload className="w-3.5 h-3.5" /> Upload
                </Button>
              </form>
            )}

            {docs.length === 0 ? (
              <p className="text-sm text-slate-500">No documents uploaded yet.</p>
            ) : (
              <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg">
                {docs.map((d) => (
                  <div key={d.id} className="p-3.5 flex flex-wrap items-center justify-between gap-3 text-sm">
                    <div>
                      <p className="font-medium text-slate-900">{d.docType} · {d.fileName}</p>
                      <p className="text-xs text-slate-500">
                        Uploaded {formatDate(d.createdAt)}{d.expiryDate ? ` · Expires ${formatDate(d.expiryDate)}` : ''} · <StatusText status={d.verificationStatus} />
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button variant="ghost" size="sm" onClick={() => void downloadProtectedFile(`/documents/${d.id}/download`, d.fileName)}>
                        <Download className="w-3.5 h-3.5" />
                      </Button>
                      {canManage && d.verificationStatus === 'Pending' && (
                        <>
                          <Button variant="secondary" size="sm" onClick={() => void handleVerifyDoc(d.id, 'Verified')}>Verify</Button>
                          <Button variant="ghost" size="sm" onClick={() => void handleVerifyDoc(d.id, 'Rejected')}>Reject</Button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}

export function CoursesAdminPage() {
  const { user, learnerProfile, refreshBootstrap, pendingIntent, setPendingIntent } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [courses, setCourses] = useState<Course[]>([]);
  const [enrollments, setEnrollments] = useState<Array<{
    id: string;
    learnerName: string;
    courseName: string;
    status: string;
    includedLessons: number;
    completedLessons: number;
    remainingLessons: number;
    extraLessons: number;
    invoiceId?: string;
    invoiceNumber?: string;
    invoiceStatus?: string;
    invoiceTotal?: number;
    invoicePaid?: number;
    invoiceBalance?: number;
  }>>([]);
  const [loading, setLoading] = useState(true);
  const [editTarget, setEditTarget] = useState<Partial<Course> | null>(null);
  const [enrollCourse, setEnrollCourse] = useState<Course | null>(null);
  const [acceptAgreement, setAcceptAgreement] = useState(false);

  const isOwner = user?.role === 'OWNER';
  const isLearner = user?.role === 'LEARNER';

  const load = async () => {
    setLoading(true);
    try {
      const [c, enr] = await Promise.all([
        apiRequest<Course[]>('/courses'),
        apiRequest<typeof enrollments>('/enrollments'),
      ]);
      setCourses(c);
      setEnrollments(enr);
      const selectedId = searchParams.get('selected') || pendingIntent?.id;
      if (isLearner && selectedId) {
        const match = c.find((x) => x.id === selectedId);
        if (match) {
          setEnrollCourse(match);
          setPendingIntent(null);
        }
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Unable to load courses.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleSaveCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    try {
      const payload = {
        code: editTarget.code || '',
        name: editTarget.name || '',
        description: editTarget.description || '',
        vehicleCategory: editTarget.vehicleCategory || 'CAR',
        price: Number(editTarget.price || 0),
        lessonCount: Number(editTarget.lessonCount || 1),
        lessonDurationMinutes: Number(editTarget.lessonDurationMinutes || 45),
        theorySessions: Number(editTarget.theorySessions || 0),
        simulatorSessions: Number(editTarget.simulatorSessions || 0),
        pickupAvailable: Boolean(editTarget.pickupAvailable),
        includesLicenceAssistance: Boolean(editTarget.includesLicenceAssistance),
        isActive: editTarget.isActive ?? true,
        isPerLesson: Boolean(editTarget.isPerLesson),
        inclusions: editTarget.inclusions || [],
      };
      if (editTarget.id) {
        await apiRequest(`/courses/${editTarget.id}`, { method: 'PATCH', body: JSON.stringify(payload) });
        toast('Course updated.', 'success');
      } else {
        await apiRequest('/courses', { method: 'POST', body: JSON.stringify(payload) });
        toast('Course created.', 'success');
      }
      setEditTarget(null);
      await refreshBootstrap();
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Save failed.', 'error');
    }
  };

  const handleLearnerEnroll = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!enrollCourse) return;
    try {
      await apiRequest('/enrollments', {
        method: 'POST',
        body: JSON.stringify({
          courseId: enrollCourse.id,
          acceptAgreement,
        }),
      });
      toast('Enrollment request submitted for Office Staff activation.', 'success');
      setEnrollCourse(null);
      setAcceptAgreement(false);
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Unable to submit enrollment.', 'error');
    }
  };

  const handleEnrollmentStatus = async (id: string, status: string, addExtraLessons?: number) => {
    try {
      const updated = await apiRequest<{ invoiceNumber?: string; invoiceCreated?: boolean }>(`/enrollments/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status, addExtraLessons }),
      });
      if (updated.invoiceCreated && updated.invoiceNumber) {
        toast(`Enrollment activated. Invoice ${updated.invoiceNumber} generated for payment.`, 'success');
      } else {
        toast('Enrollment updated.', 'success');
      }
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Update failed.', 'error');
    }
  };

  const handleGenerateInvoice = async (id: string) => {
    try {
      const res = await apiRequest<{ invoiceNumber?: string; created?: boolean }>(`/enrollments/${id}/invoice`, {
        method: 'POST',
      });
      toast(
        res.created && res.invoiceNumber
          ? `Invoice ${res.invoiceNumber} generated for payment.`
          : `Invoice ${res.invoiceNumber || ''} already exists for this enrollment.`,
        'success'
      );
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Unable to generate invoice.', 'error');
    }
  };

  if (loading) return <LoadingSkeleton />;

  return (
    <div className="space-y-8">
      <PageHeader
        title="Courses & Enrollments"
        description={isOwner ? 'Only the Owner can create, modify, activate, deactivate, or update course pricing.' : 'Explore available packages and manage enrollments.'}
        actions={
          isOwner && (
            <Button onClick={() => setEditTarget({ code: '', name: '', description: '', vehicleCategory: 'CAR', price: 5000, lessonCount: 10, lessonDurationMinutes: 45, theorySessions: 0, simulatorSessions: 0, isActive: true, inclusions: [] })}>
              <Plus className="w-4 h-4" /> New Course
            </Button>
          )
        }
      />

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {courses.map((c) => (
          <Card key={c.id} className="p-5 flex flex-col">
            <div className="flex items-start justify-between gap-2">
              <p className="text-xs font-mono text-slate-500">{c.code}</p>
              <StatusText status={c.isActive ? 'Active' : 'Inactive'} />
            </div>
            <h2 className="text-lg font-semibold text-slate-900 mt-1">{c.name}</h2>
            <p className="text-xl font-semibold font-mono tabular-nums text-blue-800 mt-1">
              {formatINR(c.price)}{c.isPerLesson ? ' / lesson' : ''}
            </p>
            <p className="text-xs text-slate-600 mt-2 flex-1">{c.description}</p>
            <p className="text-xs text-slate-500 mt-3 pt-3 border-t border-slate-100">
              {c.lessonCount} lessons × {c.lessonDurationMinutes}m · Theory: {c.theorySessions} · Sim: {c.simulatorSessions}
            </p>
            <div className="mt-4 flex gap-2">
              {isOwner && (
                <Button variant="secondary" size="sm" onClick={() => setEditTarget(c)}>Edit Package</Button>
              )}
              {isLearner && c.isActive && (
                <Button size="sm" onClick={() => setEnrollCourse(c)}>Request Enrollment</Button>
              )}
            </div>
          </Card>
        ))}
      </div>

      <section className="space-y-4">
        <h2 className="text-lg font-semibold text-slate-900">Enrollments & Lesson Credits</h2>
        {enrollments.length === 0 ? (
          <EmptyState title="No enrollments yet" description="Course enrollments and credit balances will appear here once created." />
        ) : (
          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-left text-xs font-medium text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-4">Learner</th>
                    <th className="py-3 px-4">Course</th>
                    <th className="py-3 px-4 text-right">Included</th>
                    <th className="py-3 px-4 text-right">Completed</th>
                    <th className="py-3 px-4 text-right">Remaining</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Payment</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {enrollments.map((e) => {
                    const hasBalance = Boolean(e.invoiceId && (e.invoiceBalance ?? 0) > 0);
                    const canManage = user?.role === 'OWNER' || user?.role === 'STAFF';
                    return (
                      <tr key={e.id}>
                        <td className="py-3 px-4 font-medium text-slate-900">{e.learnerName}</td>
                        <td className="py-3 px-4 text-slate-700">{e.courseName}</td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums">{e.includedLessons + e.extraLessons}</td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums">{e.completedLessons}</td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold">{e.remainingLessons}</td>
                        <td className="py-3 px-4"><StatusText status={e.status} /></td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          {e.invoiceId ? (
                            <div className="space-y-0.5">
                              <StatusText status={e.invoiceStatus || 'Unpaid'} />
                              <p className="text-xs font-mono tabular-nums text-slate-500">
                                {e.invoiceNumber} · {hasBalance ? `Due ${formatINR(e.invoiceBalance ?? 0)}` : `Paid ${formatINR(e.invoiceTotal ?? 0)}`}
                              </p>
                            </div>
                          ) : e.status === 'Requested' ? (
                            <span className="text-xs text-slate-500">After approval</span>
                          ) : e.status === 'Active' ? (
                            <span className="text-xs text-amber-700">Invoice pending</span>
                          ) : (
                            <span className="text-xs text-slate-400">—</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                          {canManage && e.status === 'Requested' && (
                            <Button size="sm" onClick={() => void handleEnrollmentStatus(e.id, 'Active')}>Activate</Button>
                          )}
                          {canManage && e.status === 'Active' && !e.invoiceId && (
                            <Button size="sm" onClick={() => void handleGenerateInvoice(e.id)}>Generate Invoice</Button>
                          )}
                          {hasBalance && e.invoiceId && (
                            <Button size="sm" onClick={() => navigate(`/app/finance?invoiceId=${encodeURIComponent(e.invoiceId!)}`)}>
                              {isLearner ? 'Pay Now' : 'Record Payment'}
                            </Button>
                          )}
                          {!hasBalance && e.invoiceId && (
                            <Button variant="secondary" size="sm" onClick={() => navigate(`/app/finance?invoiceId=${encodeURIComponent(e.invoiceId!)}`)}>
                              View Receipt
                            </Button>
                          )}
                          {canManage && e.status === 'Active' && (
                            <Button variant="secondary" size="sm" onClick={() => void handleEnrollmentStatus(e.id, 'Active', 1)}>+1 Extra Lesson</Button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        )}
      </section>

      {/* Owner Edit Course Modal */}
      <Modal open={editTarget !== null} onClose={() => setEditTarget(null)} title={editTarget?.id ? 'Edit Course' : 'New Course'} maxWidth="max-w-2xl">
        {editTarget && (
          <form onSubmit={handleSaveCourse} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input label="Course Code" required value={editTarget.code || ''} onChange={(e) => setEditTarget({ ...editTarget, code: e.target.value })} />
              <Input label="Course Name" required value={editTarget.name || ''} onChange={(e) => setEditTarget({ ...editTarget, name: e.target.value })} />
              <Input label="Price (₹)" type="number" required value={editTarget.price ?? 0} onChange={(e) => setEditTarget({ ...editTarget, price: Number(e.target.value) })} />
              <Select label="Vehicle Category" value={editTarget.vehicleCategory || 'CAR'} onChange={(e) => setEditTarget({ ...editTarget, vehicleCategory: e.target.value as Course['vehicleCategory'] })}>
                <option value="TWO_WHEELER">Two-Wheeler</option>
                <option value="CAR">Car</option>
                <option value="BOTH">Both</option>
              </Select>
              <Input label="Lesson Count" type="number" required value={editTarget.lessonCount ?? 1} onChange={(e) => setEditTarget({ ...editTarget, lessonCount: Number(e.target.value) })} />
              <Input label="Duration (minutes)" type="number" required value={editTarget.lessonDurationMinutes ?? 45} onChange={(e) => setEditTarget({ ...editTarget, lessonDurationMinutes: Number(e.target.value) })} />
              <Input label="Theory Sessions" type="number" value={editTarget.theorySessions ?? 0} onChange={(e) => setEditTarget({ ...editTarget, theorySessions: Number(e.target.value) })} />
              <Input label="Simulator Sessions" type="number" value={editTarget.simulatorSessions ?? 0} onChange={(e) => setEditTarget({ ...editTarget, simulatorSessions: Number(e.target.value) })} />
            </div>
            <Textarea label="Description" required value={editTarget.description || ''} onChange={(e) => setEditTarget({ ...editTarget, description: e.target.value })} />
            <Textarea
              label="Inclusions (one per line)"
              value={(editTarget.inclusions || []).join('\n')}
              onChange={(e) => setEditTarget({ ...editTarget, inclusions: e.target.value.split('\n').map((s) => s.trim()).filter(Boolean) })}
            />
            <div className="flex flex-wrap gap-5 text-sm">
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={Boolean(editTarget.pickupAvailable)} onChange={(e) => setEditTarget({ ...editTarget, pickupAvailable: e.target.checked })} />
                Home pickup available
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={Boolean(editTarget.includesLicenceAssistance)} onChange={(e) => setEditTarget({ ...editTarget, includesLicenceAssistance: e.target.checked })} />
                Licence assistance included
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={editTarget.isActive ?? true} onChange={(e) => setEditTarget({ ...editTarget, isActive: e.target.checked })} />
                Active
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" type="button" onClick={() => setEditTarget(null)}>Cancel</Button>
              <Button type="submit">Save Course</Button>
            </div>
          </form>
        )}
      </Modal>

      {/* Learner Enroll Modal */}
      <Modal open={enrollCourse !== null} onClose={() => setEnrollCourse(null)} title={`Request Enrollment: ${enrollCourse?.name || ''}`}>
        {enrollCourse && (
          <form onSubmit={handleLearnerEnroll} className="space-y-4">
            <p className="text-sm text-slate-700">
              Package fee: <strong className="font-mono">{formatINR(enrollCourse.price)}</strong> · {enrollCourse.lessonCount} lessons × {enrollCourse.lessonDurationMinutes} min.
            </p>
            <ul className="space-y-1 text-xs text-slate-600">
              {enrollCourse.inclusions.map((inc, i) => (
                <li key={i} className="flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                  <span>{inc}</span>
                </li>
              ))}
            </ul>
            <label className="flex items-start gap-2 text-xs text-slate-700 p-3 bg-slate-50 rounded-lg border border-slate-200">
              <input type="checkbox" required checked={acceptAgreement} onChange={(e) => setAcceptAgreement(e.target.checked)} className="mt-0.5" />
              <span>
                I acknowledge the digital enrollment agreement (v1.0): practical lessons require staff verification of age and documents, and cancellations less than 3 hours prior count against the course allowance.
                {learnerProfile?.registrationStatus !== 'Approved' && ' My account is currently Pending staff approval.'}
              </span>
            </label>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" type="button" onClick={() => setEnrollCourse(null)}>Cancel</Button>
              <Button type="submit">Submit Enrollment Request</Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
