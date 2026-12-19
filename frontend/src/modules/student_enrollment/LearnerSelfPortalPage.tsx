import {useCallback, useEffect, useState, type FormEvent} from 'react';
import {AlertCircle, CheckCircle2, Download, FilePlus2, Save} from 'lucide-react';
import {
  Button,
  Card,
  EmptyState,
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
  DOCUMENT_STATUS_META,
  ENROLLMENT_STATUS_META,
  LICENCE_LABEL,
  formatBytes,
  formatDateOnly,
  formatInr,
} from './labels';
import {studentEnrollmentService} from './service';
import type {DocumentTypeConfig, Enrollment, LearnerDetail, LearnerDocument} from './types';

export function LearnerSelfPortalPage() {
  const [profile, setProfile] = useState<LearnerDetail | null>(null);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [documents, setDocuments] = useState<LearnerDocument[]>([]);
  const [docTypes, setDocTypes] = useState<DocumentTypeConfig[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [form, setForm] = useState({
    phone: '',
    address: '',
    city: '',
    emergency_contact_name: '',
    emergency_contact_phone: '',
    emergency_contact_relation: '',
    pickup_required: false,
    pickup_location: '',
    woman_instructor_preferred: false,
  });
  const [isSaving, setIsSaving] = useState(false);

  const [uploadOpen, setUploadOpen] = useState(false);
  const [docTypeId, setDocTypeId] = useState('');
  const [docFile, setDocFile] = useState<File | null>(null);
  const [docNumber, setDocNumber] = useState('');
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);

  const loadAll = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const me = await studentEnrollmentService.getMyLearnerProfile();
      setProfile(me);
      if (me) {
        setForm({
          phone: me.phone,
          address: me.address || '',
          city: me.city || 'Pune',
          emergency_contact_name: me.emergency_contact_name || '',
          emergency_contact_phone: me.emergency_contact_phone || '',
          emergency_contact_relation: me.emergency_contact_relation || '',
          pickup_required: me.pickup_required,
          pickup_location: me.pickup_location || '',
          woman_instructor_preferred: me.woman_instructor_preferred,
        });
        const [enrRes, docsRes, typesRes] = await Promise.all([
          studentEnrollmentService.listEnrollments({page_size: 20}),
          studentEnrollmentService.listLearnerDocuments(me.id),
          studentEnrollmentService.listDocumentTypes(),
        ]);
        setEnrollments(enrRes.items);
        setDocuments(docsRes);
        setDocTypes(typesRes);
        if (typesRes.length > 0 && !docTypeId) setDocTypeId(typesRes[0].id);
      }
    } catch (err) {
      setError((err as NormalizedApiError).message || 'Could not load your learner details.');
    } finally {
      setIsLoading(false);
    }
  }, [docTypeId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setFeedback(null);
    try {
      await studentEnrollmentService.updateMyLearnerProfile({
        phone: form.phone.trim(),
        address: form.address.trim() || null,
        city: form.city.trim() || null,
        emergency_contact_name: form.emergency_contact_name.trim() || null,
        emergency_contact_phone: form.emergency_contact_phone.trim() || null,
        emergency_contact_relation: form.emergency_contact_relation.trim() || null,
        pickup_required: form.pickup_required,
        pickup_location: form.pickup_location.trim() || null,
        woman_instructor_preferred: form.woman_instructor_preferred,
      });
      setFeedback('Your profile details have been updated.');
      await loadAll();
    } catch (err) {
      setError((err as NormalizedApiError).message || 'Unable to update profile.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleUpload = async (e: FormEvent) => {
    e.preventDefault();
    if (!profile || !docFile) return;
    setUploadError(null);
    setIsUploading(true);
    try {
      await studentEnrollmentService.uploadLearnerDocument(profile.id, {
        document_type_id: docTypeId,
        file: docFile,
        document_number: docNumber,
      });
      setUploadOpen(false);
      setDocFile(null);
      setDocNumber('');
      setFeedback('Document uploaded. Office staff will verify it shortly.');
      await loadAll();
    } catch (err) {
      setUploadError((err as NormalizedApiError).message || 'Upload failed.');
    } finally {
      setIsUploading(false);
    }
  };

  if (isLoading) return <LoadingState label="Loading your enrollment portal..." />;
  if (error) return <ErrorState message={error} onRetry={() => void loadAll()} />;

  if (!profile) {
    return (
      <div className="space-y-6">
        <PageHeader
          meta="Unified Learner / Parent Account"
          title="My Enrollment & Documents"
          description="View your enrolled courses, update permitted contact details, and upload KYC documents."
        />
        <Card>
          <EmptyState
            title="No learner profile linked yet"
            description="Ask the FirstGear office team to link your learner profile to this account."
          />
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        meta={`${profile.learner_code} · Learner's Licence: ${LICENCE_LABEL[profile.learners_licence_status]}`}
        title={profile.full_name}
        description="Manage your contact details, view enrolled courses, and upload your required documents."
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
        <h3 className="text-sm font-semibold text-[#2A1438]">My enrolled courses</h3>
        {enrollments.length === 0 ? (
          <p className="text-xs text-[#6E5780]">No active course enrollments yet.</p>
        ) : (
          <div className="divide-y divide-[#EFE7F5]">
            {enrollments.map((enr) => {
              const meta = ENROLLMENT_STATUS_META[enr.status];
              return (
                <div key={enr.id} className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-sm">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-[#2A1438]">{enr.course_name}</span>
                      <StatusIndicator label={meta.label} tone={meta.tone} />
                    </div>
                    <p className="text-xs text-[#6E5780]">
                      {enr.enrollment_code} · Start: {formatDateOnly(enr.start_date)} · Instructor:{' '}
                      {enr.assigned_instructor_name || 'TBD'}
                    </p>
                  </div>
                  <div className="text-xs sm:text-right text-[#4C365C]">
                    <p className="font-semibold text-[#48235C] tabular-nums">
                      Course fee: {formatInr(enr.course_fee_snapshot_inr)}
                    </p>
                    <p>Lesson credits allocated: {enr.allocated_lesson_credits}</p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="space-y-4">
          <h3 className="text-sm font-semibold text-[#2A1438]">Update permitted profile details</h3>
          <form onSubmit={handleSave} className="space-y-3">
            <Input
              label="Phone number"
              required
              value={form.phone}
              onChange={(e) => setForm((f) => ({...f, phone: e.target.value}))}
            />
            <Input
              label="Address"
              value={form.address}
              onChange={(e) => setForm((f) => ({...f, address: e.target.value}))}
            />
            <Input
              label="City"
              value={form.city}
              onChange={(e) => setForm((f) => ({...f, city: e.target.value}))}
            />
            <div className="grid gap-3 sm:grid-cols-2">
              <Input
                label="Emergency contact"
                value={form.emergency_contact_name}
                onChange={(e) => setForm((f) => ({...f, emergency_contact_name: e.target.value}))}
              />
              <Input
                label="Emergency phone"
                value={form.emergency_contact_phone}
                onChange={(e) => setForm((f) => ({...f, emergency_contact_phone: e.target.value}))}
              />
            </div>
            <div className="flex flex-wrap gap-4 text-xs text-[#3A1B4C]">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.pickup_required}
                  onChange={(e) => setForm((f) => ({...f, pickup_required: e.target.checked}))}
                />
                Home pickup required
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.woman_instructor_preferred}
                  onChange={(e) =>
                    setForm((f) => ({...f, woman_instructor_preferred: e.target.checked}))
                  }
                />
                Prefer woman instructor
              </label>
            </div>
            {form.pickup_required && (
              <Input
                label="Pickup location"
                value={form.pickup_location}
                onChange={(e) => setForm((f) => ({...f, pickup_location: e.target.value}))}
              />
            )}
            <Button type="submit" size="sm" isLoading={isSaving} leftIcon={<Save className="h-3.5 w-3.5" />}>
              Save changes
            </Button>
          </form>
        </Card>

        <Card className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#2A1438]">My documents ({documents.length})</h3>
            <Button
              size="sm"
              variant="secondary"
              leftIcon={<FilePlus2 className="h-3.5 w-3.5" />}
              onClick={() => {
                setUploadError(null);
                setUploadOpen(true);
              }}
            >
              Upload
            </Button>
          </div>
          {documents.length === 0 ? (
            <p className="text-xs text-[#6E5780]">
              Upload your ID proof, address proof, passport photo, and learner's licence (if issued).
            </p>
          ) : (
            <div className="divide-y divide-[#EFE7F5]">
              {documents.map((doc) => {
                const meta = DOCUMENT_STATUS_META[doc.status];
                return (
                  <div key={doc.id} className="py-3 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-[#2A1438] truncate">
                          {doc.document_type_label}
                        </span>
                        <StatusIndicator label={meta.label} tone={meta.tone} />
                      </div>
                      <p className="text-[#6E5780] truncate">
                        {doc.original_filename} · {formatBytes(doc.file_size_bytes)} ·{' '}
                        {formatUtcDateTime(doc.uploaded_at)}
                      </p>
                      {doc.rejection_reason && (
                        <p className="text-[#991B1B]">Reason: {doc.rejection_reason}</p>
                      )}
                    </div>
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
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      </div>

      <Modal
        isOpen={uploadOpen}
        onClose={() => setUploadOpen(false)}
        title="Upload document"
        footer={
          <>
            <Button variant="outline" onClick={() => setUploadOpen(false)}>Cancel</Button>
            <Button type="submit" form="self-upload-form" isLoading={isUploading}>Upload</Button>
          </>
        }
      >
        <form id="self-upload-form" onSubmit={handleUpload} className="space-y-4">
          {uploadError && (
            <div className="flex items-start gap-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs text-[#991B1B]">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{uploadError}</span>
            </div>
          )}
          <Select
            label="Document type"
            required
            value={docTypeId}
            options={docTypes.map((t) => ({label: t.label, value: t.id}))}
            onChange={(e) => setDocTypeId(e.target.value)}
          />
          <Input
            label="Document number (optional)"
            value={docNumber}
            onChange={(e) => setDocNumber(e.target.value)}
          />
          <input
            type="file"
            required
            accept=".pdf,.jpg,.jpeg,.png,.webp"
            onChange={(e) => setDocFile(e.target.files?.[0] || null)}
            className="w-full text-xs text-[#4C365C] file:mr-3 file:rounded-lg file:border-0 file:bg-[#F6ECFA] file:px-3 file:py-2 file:text-xs file:font-medium file:text-[#48235C]"
          />
        </form>
      </Modal>
    </div>
  );
}
