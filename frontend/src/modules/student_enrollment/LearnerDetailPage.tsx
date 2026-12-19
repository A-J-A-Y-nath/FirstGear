import {useCallback, useEffect, useState, type FormEvent} from 'react';
import {Link, useParams} from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Download,
  FilePlus2,
  Plus,
  XCircle,
} from 'lucide-react';
import {useAuth} from '../../auth/useAuth';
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
import {UserRole} from '../../types/auth';
import {formatUtcDateTime} from '../../utils/format';
import {
  DOCUMENT_STATUS_META,
  ENROLLMENT_STATUS_META,
  EXPERIENCE_LABEL,
  LICENCE_LABEL,
  LICENCE_STATUS_OPTIONS,
  PAYMENT_METHOD_LABEL,
  PAYMENT_METHOD_OPTIONS,
  VEHICLE_LABEL,
  formatBytes,
  formatDateOnly,
  formatInr,
} from './labels';
import {studentEnrollmentService} from './service';
import type {
  Course,
  DocumentTypeConfig,
  Enrollment,
  InitialPaymentMethod,
  LearnerDetail,
  LearnerDocument,
  LicenceStatus,
  StaffOption,
} from './types';

export function LearnerDetailPage() {
  const {learnerId} = useParams<{learnerId: string}>();
  const {user} = useAuth();
  const isStaff = user?.role === UserRole.ADMIN_OWNER || user?.role === UserRole.OFFICE_STAFF;
  const isInstructor = user?.role === UserRole.INSTRUCTOR;

  const [learner, setLearner] = useState<LearnerDetail | null>(null);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [documents, setDocuments] = useState<LearnerDocument[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [docTypes, setDocTypes] = useState<DocumentTypeConfig[]>([]);
  const [instructors, setInstructors] = useState<StaffOption[]>([]);

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Enroll modal
  const [enrollOpen, setEnrollOpen] = useState(false);
  const [enrollError, setEnrollError] = useState<string | null>(null);
  const [enrollSaving, setEnrollSaving] = useState(false);
  const [enrollForm, setEnrollForm] = useState({
    course_id: '',
    start_date: new Date().toISOString().slice(0, 10),
    assigned_instructor_id: '',
    govt_fee_estimate_inr: '0',
    discount_inr: '0',
    initial_payment_amount_inr: '0',
    initial_payment_method: 'upi' as InitialPaymentMethod,
    initial_payment_reference: '',
    notes: '',
  });

  // Upload document modal
  const [docOpen, setDocOpen] = useState(false);
  const [docError, setDocError] = useState<string | null>(null);
  const [docUploading, setDocUploading] = useState(false);
  const [docTypeId, setDocTypeId] = useState('');
  const [docNumber, setDocNumber] = useState('');
  const [docExpiresAt, setDocExpiresAt] = useState('');
  const [docFile, setDocFile] = useState<File | null>(null);

  // Reject document modal
  const [rejectTarget, setRejectTarget] = useState<LearnerDocument | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  // Edit profile modal
  const [editOpen, setEditOpen] = useState(false);
  const [editSaving, setEditSaving] = useState(false);
  const [editForm, setEditForm] = useState({
    phone: '',
    address: '',
    city: '',
    learners_licence_status: 'none' as LicenceStatus,
    learners_licence_number: '',
    learners_licence_issued_at: '',
    learners_licence_expires_at: '',
    assigned_instructor_id: '',
    pickup_required: false,
    pickup_location: '',
    woman_instructor_preferred: false,
  });

  const loadAll = useCallback(async () => {
    if (!learnerId) return;
    setIsLoading(true);
    setError(null);
    try {
      const profile = await studentEnrollmentService.getLearner(learnerId);
      setLearner(profile);
      setEditForm({
        phone: profile.phone,
        address: profile.address || '',
        city: profile.city || 'Pune',
        learners_licence_status: profile.learners_licence_status,
        learners_licence_number: profile.learners_licence_number || '',
        learners_licence_issued_at: profile.learners_licence_issued_at || '',
        learners_licence_expires_at: profile.learners_licence_expires_at || '',
        assigned_instructor_id: profile.assigned_instructor_id || '',
        pickup_required: profile.pickup_required,
        pickup_location: profile.pickup_location || '',
        woman_instructor_preferred: profile.woman_instructor_preferred,
      });

      const enrRes = await studentEnrollmentService.listEnrollments({learner_id: learnerId, page_size: 50});
      setEnrollments(enrRes.items);

      if (!isInstructor) {
        const [docs, types] = await Promise.all([
          studentEnrollmentService.listLearnerDocuments(learnerId),
          studentEnrollmentService.listDocumentTypes(),
        ]);
        setDocuments(docs);
        setDocTypes(types);
        if (types.length > 0 && !docTypeId) setDocTypeId(types[0].id);
      }

      if (isStaff) {
        const [crs, staff] = await Promise.all([
          studentEnrollmentService.listCourses({page_size: 100}),
          studentEnrollmentService.getStaffOptions(),
        ]);
        setCourses(crs.items);
        if (crs.items.length > 0 && !enrollForm.course_id) {
          setEnrollForm((f) => ({...f, course_id: crs.items[0].id}));
        }
        setInstructors(staff.filter((s) => s.role === 'instructor' || s.role === 'admin_owner'));
      }
    } catch (err) {
      setError((err as NormalizedApiError).message || 'Could not load learner profile.');
    } finally {
      setIsLoading(false);
    }
  }, [learnerId, isStaff, isInstructor, docTypeId, enrollForm.course_id]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleUpdateProfile = async (e: FormEvent) => {
    e.preventDefault();
    if (!learner) return;
    setEditSaving(true);
    try {
      await studentEnrollmentService.updateLearner(learner.id, {
        phone: editForm.phone.trim(),
        address: editForm.address.trim() || null,
        city: editForm.city.trim() || null,
        learners_licence_status: editForm.learners_licence_status,
        learners_licence_number: editForm.learners_licence_number.trim() || null,
        learners_licence_issued_at: editForm.learners_licence_issued_at || null,
        learners_licence_expires_at: editForm.learners_licence_expires_at || null,
        assigned_instructor_id: editForm.assigned_instructor_id || null,
        pickup_required: editForm.pickup_required,
        pickup_location: editForm.pickup_location.trim() || null,
        woman_instructor_preferred: editForm.woman_instructor_preferred,
      });
      setEditOpen(false);
      setFeedback('Learner profile updated.');
      await loadAll();
    } catch (err) {
      setError((err as NormalizedApiError).message || 'Could not update profile.');
    } finally {
      setEditSaving(false);
    }
  };

  const handleEnroll = async (e: FormEvent) => {
    e.preventDefault();
    if (!learner) return;
    setEnrollError(null);
    setEnrollSaving(true);
    try {
      const created = await studentEnrollmentService.createEnrollment({
        learner_id: learner.id,
        course_id: enrollForm.course_id,
        start_date: enrollForm.start_date || null,
        assigned_instructor_id: enrollForm.assigned_instructor_id || null,
        govt_fee_estimate_inr: Number(enrollForm.govt_fee_estimate_inr) || 0,
        discount_inr: Number(enrollForm.discount_inr) || 0,
        initial_payment_amount_inr: Number(enrollForm.initial_payment_amount_inr) || 0,
        initial_payment_method: enrollForm.initial_payment_method,
        initial_payment_reference: enrollForm.initial_payment_reference.trim() || null,
        notes: enrollForm.notes.trim() || null,
      });
      setEnrollOpen(false);
      setFeedback(
        `Enrolled ${learner.full_name} in ${created.course_name} (${created.enrollment_code}). Credits allocated: ${created.allocated_lesson_credits}.`,
      );
      await loadAll();
    } catch (err) {
      setEnrollError((err as NormalizedApiError).message || 'Could not create enrollment.');
    } finally {
      setEnrollSaving(false);
    }
  };

  const handleUploadDoc = async (e: FormEvent) => {
    e.preventDefault();
    if (!learner || !docFile) return;
    setDocError(null);
    setDocUploading(true);
    try {
      await studentEnrollmentService.uploadLearnerDocument(learner.id, {
        document_type_id: docTypeId,
        file: docFile,
        document_number: docNumber,
        expires_at: docExpiresAt,
      });
      setDocOpen(false);
      setDocFile(null);
      setDocNumber('');
      setDocExpiresAt('');
      setFeedback('Document uploaded securely.');
      await loadAll();
    } catch (err) {
      setDocError((err as NormalizedApiError).message || 'Document upload failed.');
    } finally {
      setDocUploading(false);
    }
  };

  const handleVerify = async (doc: LearnerDocument) => {
    try {
      await studentEnrollmentService.updateDocumentStatus(doc.id, {status: 'verified'});
      setFeedback(`Verified ${doc.document_type_label}.`);
      await loadAll();
    } catch (err) {
      setError((err as NormalizedApiError).message || 'Could not verify document.');
    }
  };

  const handleReject = async (e: FormEvent) => {
    e.preventDefault();
    if (!rejectTarget) return;
    try {
      await studentEnrollmentService.updateDocumentStatus(rejectTarget.id, {
        status: 'rejected',
        rejection_reason: rejectReason.trim(),
      });
      setRejectTarget(null);
      setRejectReason('');
      setFeedback('Document rejected with reason.');
      await loadAll();
    } catch (err) {
      setError((err as NormalizedApiError).message || 'Could not reject document.');
    }
  };

  if (isLoading) return <LoadingState label="Loading learner profile..." />;
  if (error || !learner) return <ErrorState message={error || 'Learner not found.'} onRetry={() => void loadAll()} />;

  const backPath = isStaff ? '/office-staff/learners' : '/instructor/learners';

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2 text-xs text-[#6E5780]">
        <Link to={backPath} className="inline-flex items-center gap-1 hover:text-[#48235C]">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Learners
        </Link>
      </div>

      <PageHeader
        meta={`${learner.learner_code} · Unified Learner / Parent Profile`}
        title={learner.full_name}
        description={`${learner.phone}${learner.email ? ` · ${learner.email}` : ''}`}
        actions={
          isStaff ? (
            <>
              <Button variant="outline" size="sm" onClick={() => setEditOpen(true)}>
                Edit profile
              </Button>
              <Button
                variant="secondary"
                size="sm"
                leftIcon={<FilePlus2 className="h-3.5 w-3.5" />}
                onClick={() => {
                  setDocError(null);
                  setDocOpen(true);
                }}
              >
                Upload document
              </Button>
              <Button
                size="sm"
                leftIcon={<Plus className="h-3.5 w-3.5" />}
                onClick={() => {
                  setEnrollError(null);
                  setEnrollOpen(true);
                }}
              >
                Enroll in course
              </Button>
            </>
          ) : undefined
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

      <Card className="space-y-4">
        <h3 className="text-sm font-semibold text-[#2A1438]">Profile & preferences</h3>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 text-sm">
          <div>
            <p className="text-xs text-[#6E5780]">Vehicle preference</p>
            <p className="font-medium text-[#2A1438]">{VEHICLE_LABEL[learner.vehicle_preference]}</p>
          </div>
          <div>
            <p className="text-xs text-[#6E5780]">Driving experience</p>
            <p className="font-medium text-[#2A1438]">{EXPERIENCE_LABEL[learner.driving_experience]}</p>
          </div>
          <div>
            <p className="text-xs text-[#6E5780]">Learner's licence</p>
            <p className="font-medium text-[#2A1438]">
              {LICENCE_LABEL[learner.learners_licence_status]}
              {learner.learners_licence_number ? ` · ${learner.learners_licence_number}` : ''}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#6E5780]">Assigned instructor</p>
            <p className="font-medium text-[#2A1438]">
              {learner.assigned_instructor_name || 'Unassigned'}
              {learner.woman_instructor_preferred ? ' (prefers woman instructor)' : ''}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#6E5780]">Pickup</p>
            <p className="font-medium text-[#2A1438]">
              {learner.pickup_required
                ? `Yes${learner.pickup_location ? ` — ${learner.pickup_location}` : ''}`
                : 'No'}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#6E5780]">Emergency contact</p>
            <p className="font-medium text-[#2A1438]">
              {learner.emergency_contact_name
                ? `${learner.emergency_contact_name} (${learner.emergency_contact_phone || '—'})`
                : 'Not recorded'}
            </p>
          </div>
          {!isInstructor && (
            <>
              <div>
                <p className="text-xs text-[#6E5780]">Date of birth</p>
                <p className="font-medium text-[#2A1438]">{formatDateOnly(learner.date_of_birth)}</p>
              </div>
              <div>
                <p className="text-xs text-[#6E5780]">Address</p>
                <p className="font-medium text-[#2A1438]">
                  {[learner.address, learner.city].filter(Boolean).join(', ') || 'Not recorded'}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#6E5780]">LL expiry date</p>
                <p className="font-medium text-[#2A1438]">
                  {formatDateOnly(learner.learners_licence_expires_at)}
                </p>
              </div>
            </>
          )}
        </div>
      </Card>

      <Card className="space-y-4">
        <h3 className="text-sm font-semibold text-[#2A1438]">Enrollment history ({enrollments.length})</h3>
        {enrollments.length === 0 ? (
          <p className="text-xs text-[#6E5780]">No course enrollments yet.</p>
        ) : (
          <div className="divide-y divide-[#EFE7F5]">
            {enrollments.map((enr) => {
              const meta = ENROLLMENT_STATUS_META[enr.status];
              return (
                <div key={enr.id} className="py-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between text-sm">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-[#2A1438]">{enr.course_name}</span>
                      <StatusIndicator label={meta.label} tone={meta.tone} />
                    </div>
                    <p className="text-xs text-[#6E5780] font-mono">
                      {enr.enrollment_code} · Credits: {enr.allocated_lesson_credits} ({enr.credit_allocation_ref || '—'})
                    </p>
                    <p className="text-xs text-[#5F4770]">
                      Start: {formatDateOnly(enr.start_date)} · Instructor: {enr.assigned_instructor_name || 'TBD'}
                    </p>
                  </div>
                  {!isInstructor && (
                    <div className="text-left sm:text-right text-xs space-y-0.5">
                      <p className="font-semibold text-[#48235C] tabular-nums">
                        Fee: {formatInr(enr.course_fee_snapshot_inr)}
                        {Number(enr.govt_fee_estimate_inr) > 0 && ` + Govt ${formatInr(enr.govt_fee_estimate_inr)}`}
                      </p>
                      <p className="text-[#5F4770]">
                        Initial: {formatInr(enr.initial_payment_amount_inr)} ({enr.initial_payment_method ? PAYMENT_METHOD_LABEL[enr.initial_payment_method] : '—'})
                      </p>
                      <p className="font-mono text-[11px] text-[#6E5780]">
                        Finance: {enr.finance_invoice_ref || enr.finance_sync_status}
                      </p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {!isInstructor && (
        <Card className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#2A1438]">
              Learner documents ({documents.length})
            </h3>
            <Button
              size="sm"
              variant="outline"
              leftIcon={<FilePlus2 className="h-3.5 w-3.5" />}
              onClick={() => {
                setDocError(null);
                setDocOpen(true);
              }}
            >
              Upload
            </Button>
          </div>
          {documents.length === 0 ? (
            <p className="text-xs text-[#6E5780]">No documents uploaded yet.</p>
          ) : (
            <div className="divide-y divide-[#EFE7F5]">
              {documents.map((doc) => {
                const meta = DOCUMENT_STATUS_META[doc.status];
                return (
                  <div
                    key={doc.id}
                    className="py-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between text-sm"
                  >
                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium text-[#2A1438]">{doc.document_type_label}</span>
                        <StatusIndicator label={meta.label} tone={meta.tone} />
                      </div>
                      <p className="text-xs text-[#6E5780]">
                        {doc.original_filename} · {formatBytes(doc.file_size_bytes)} · Uploaded{' '}
                        {formatUtcDateTime(doc.uploaded_at)}
                      </p>
                      {doc.rejection_reason && (
                        <p className="text-xs text-[#991B1B]">Rejection reason: {doc.rejection_reason}</p>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        leftIcon={<Download className="h-3.5 w-3.5" />}
                        onClick={() =>
                          void studentEnrollmentService.downloadDocument(doc.id, doc.original_filename)
                        }
                      >
                        Download
                      </Button>
                      {isStaff && doc.status !== 'verified' && (
                        <Button
                          variant="secondary"
                          size="sm"
                          leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}
                          onClick={() => void handleVerify(doc)}
                        >
                          Verify
                        </Button>
                      )}
                      {isStaff && doc.status !== 'rejected' && (
                        <Button
                          variant="ghost"
                          size="sm"
                          leftIcon={<XCircle className="h-3.5 w-3.5" />}
                          onClick={() => {
                            setRejectTarget(doc);
                            setRejectReason('');
                          }}
                        >
                          Reject
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      )}

      {/* Enroll Modal */}
      <Modal
        isOpen={enrollOpen}
        onClose={() => setEnrollOpen(false)}
        title="Enroll learner in course"
        description="Creates an enrollment with locked fee snapshot and handoffs to Finance and Lesson Credit contracts."
        footer={
          <>
            <Button variant="outline" onClick={() => setEnrollOpen(false)}>Cancel</Button>
            <Button type="submit" form="enroll-modal-form" isLoading={enrollSaving}>
              Confirm enrollment
            </Button>
          </>
        }
      >
        <form id="enroll-modal-form" onSubmit={handleEnroll} className="space-y-4">
          {enrollError && (
            <div className="flex items-start gap-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs text-[#991B1B]">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{enrollError}</span>
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <Select
              label="Course"
              required
              value={enrollForm.course_id}
              options={courses.map((c) => ({
                label: `${c.name} (${formatInr(c.price_inr)})`,
                value: c.id,
              }))}
              onChange={(e) => setEnrollForm((f) => ({...f, course_id: e.target.value}))}
            />
            <Input
              label="Start date"
              type="date"
              value={enrollForm.start_date}
              onChange={(e) => setEnrollForm((f) => ({...f, start_date: e.target.value}))}
            />
            <Select
              label="Assigned instructor"
              value={enrollForm.assigned_instructor_id}
              options={[
                {label: 'Use learner default', value: ''},
                ...instructors.map((i) => ({label: i.full_name, value: i.id})),
              ]}
              onChange={(e) => setEnrollForm((f) => ({...f, assigned_instructor_id: e.target.value}))}
            />
            <Input
              label="Govt licence fee estimate (INR)"
              type="number"
              min={0}
              value={enrollForm.govt_fee_estimate_inr}
              onChange={(e) => setEnrollForm((f) => ({...f, govt_fee_estimate_inr: e.target.value}))}
            />
            <Input
              label="Discount (INR)"
              type="number"
              min={0}
              value={enrollForm.discount_inr}
              onChange={(e) => setEnrollForm((f) => ({...f, discount_inr: e.target.value}))}
            />
            <Input
              label="Initial payment (INR)"
              type="number"
              min={0}
              value={enrollForm.initial_payment_amount_inr}
              onChange={(e) =>
                setEnrollForm((f) => ({...f, initial_payment_amount_inr: e.target.value}))
              }
            />
            <Select
              label="Payment method"
              value={enrollForm.initial_payment_method}
              options={PAYMENT_METHOD_OPTIONS}
              onChange={(e) =>
                setEnrollForm((f) => ({
                  ...f,
                  initial_payment_method: e.target.value as InitialPaymentMethod,
                }))
              }
            />
            <Input
              label="Payment reference (optional)"
              value={enrollForm.initial_payment_reference}
              onChange={(e) =>
                setEnrollForm((f) => ({...f, initial_payment_reference: e.target.value}))
              }
            />
          </div>
        </form>
      </Modal>

      {/* Upload Document Modal */}
      <Modal
        isOpen={docOpen}
        onClose={() => setDocOpen(false)}
        title="Upload private learner document"
        description="Files are stored securely outside the database with SHA-256 checksums and protected downloads."
        footer={
          <>
            <Button variant="outline" onClick={() => setDocOpen(false)}>Cancel</Button>
            <Button type="submit" form="upload-doc-form" isLoading={docUploading}>Upload</Button>
          </>
        }
      >
        <form id="upload-doc-form" onSubmit={handleUploadDoc} className="space-y-4">
          {docError && (
            <div className="flex items-start gap-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs text-[#991B1B]">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{docError}</span>
            </div>
          )}
          <Select
            label="Document type"
            required
            value={docTypeId}
            options={docTypes.map((t) => ({
              label: `${t.label}${t.is_required ? ' (Required)' : ''}`,
              value: t.id,
            }))}
            onChange={(e) => setDocTypeId(e.target.value)}
          />
          <Input
            label="Document number (optional)"
            value={docNumber}
            onChange={(e) => setDocNumber(e.target.value)}
          />
          <Input
            label="Expiry date (optional)"
            type="date"
            value={docExpiresAt}
            onChange={(e) => setDocExpiresAt(e.target.value)}
          />
          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-[#3A1B4C]">File (PDF, JPG, PNG, WebP)</label>
            <input
              type="file"
              required
              accept=".pdf,.jpg,.jpeg,.png,.webp"
              onChange={(e) => setDocFile(e.target.files?.[0] || null)}
              className="w-full text-xs text-[#4C365C] file:mr-3 file:rounded-lg file:border-0 file:bg-[#F6ECFA] file:px-3 file:py-2 file:text-xs file:font-medium file:text-[#48235C]"
            />
          </div>
        </form>
      </Modal>

      {/* Reject Document Modal */}
      <Modal
        isOpen={Boolean(rejectTarget)}
        onClose={() => setRejectTarget(null)}
        title="Reject document"
        footer={
          <>
            <Button variant="outline" onClick={() => setRejectTarget(null)}>Cancel</Button>
            <Button type="submit" form="reject-doc-form" variant="danger">Reject</Button>
          </>
        }
      >
        <form id="reject-doc-form" onSubmit={handleReject} className="space-y-3">
          <p className="text-xs text-[#5F4770]">
            Explain why <strong>{rejectTarget?.document_type_label}</strong> is rejected so the learner can re-upload.
          </p>
          <textarea
            required
            rows={3}
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            className="w-full rounded-lg border border-[#D8C7E5] px-3.5 py-2 text-sm text-[#2A1438]"
            placeholder="Image is blurry or corner is cropped..."
          />
        </form>
      </Modal>

      {/* Edit Profile Modal */}
      <Modal
        isOpen={editOpen}
        onClose={() => setEditOpen(false)}
        title="Edit learner profile"
        footer={
          <>
            <Button variant="outline" onClick={() => setEditOpen(false)}>Cancel</Button>
            <Button type="submit" form="edit-learner-form" isLoading={editSaving}>Save changes</Button>
          </>
        }
      >
        <form id="edit-learner-form" onSubmit={handleUpdateProfile} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Phone"
              required
              value={editForm.phone}
              onChange={(e) => setEditForm((f) => ({...f, phone: e.target.value}))}
            />
            <Input
              label="City"
              value={editForm.city}
              onChange={(e) => setEditForm((f) => ({...f, city: e.target.value}))}
            />
            <Select
              label="Learner's licence status"
              value={editForm.learners_licence_status}
              options={LICENCE_STATUS_OPTIONS}
              onChange={(e) =>
                setEditForm((f) => ({...f, learners_licence_status: e.target.value as LicenceStatus}))
              }
            />
            <Input
              label="LL number"
              value={editForm.learners_licence_number}
              onChange={(e) => setEditForm((f) => ({...f, learners_licence_number: e.target.value}))}
            />
            <Input
              label="LL issued date"
              type="date"
              value={editForm.learners_licence_issued_at}
              onChange={(e) => setEditForm((f) => ({...f, learners_licence_issued_at: e.target.value}))}
            />
            <Input
              label="LL expiry date"
              type="date"
              value={editForm.learners_licence_expires_at}
              onChange={(e) => setEditForm((f) => ({...f, learners_licence_expires_at: e.target.value}))}
            />
            <Select
              label="Assigned instructor"
              value={editForm.assigned_instructor_id}
              options={[
                {label: 'Unassigned', value: ''},
                ...instructors.map((i) => ({label: i.full_name, value: i.id})),
              ]}
              onChange={(e) => setEditForm((f) => ({...f, assigned_instructor_id: e.target.value}))}
            />
          </div>
          <Input
            label="Address"
            value={editForm.address}
            onChange={(e) => setEditForm((f) => ({...f, address: e.target.value}))}
          />
          <div className="flex flex-wrap gap-5 text-xs text-[#3A1B4C]">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={editForm.pickup_required}
                onChange={(e) => setEditForm((f) => ({...f, pickup_required: e.target.checked}))}
              />
              Home pickup required
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={editForm.woman_instructor_preferred}
                onChange={(e) =>
                  setEditForm((f) => ({...f, woman_instructor_preferred: e.target.checked}))
                }
              />
              Woman instructor preferred
            </label>
          </div>
          {editForm.pickup_required && (
            <Input
              label="Pickup location"
              value={editForm.pickup_location}
              onChange={(e) => setEditForm((f) => ({...f, pickup_location: e.target.value}))}
            />
          )}
        </form>
      </Modal>
    </div>
  );
}
