import {useCallback, useEffect, useState, type FormEvent} from 'react';
import {Link} from 'react-router-dom';
import {CheckCircle2, Download, Plus, RefreshCw, Search, XCircle} from 'lucide-react';
import {useAuth} from '../../auth/useAuth';
import {
  Button,
  Card,
  DataTable,
  ErrorState,
  Input,
  Modal,
  PageHeader,
  Select,
  StatusIndicator,
} from '../../components/ui';
import type {NormalizedApiError} from '../../types/api';
import {UserRole} from '../../types/auth';
import {formatUtcDateTime} from '../../utils/format';
import {DOCUMENT_STATUS_META, DOCUMENT_STATUS_OPTIONS, formatBytes} from './labels';
import {studentEnrollmentService} from './service';
import type {DocumentStatus, DocumentTypeConfig, LearnerDocument} from './types';

export function DocumentsPage() {
  const {user} = useAuth();
  const isAdmin = user?.role === UserRole.ADMIN_OWNER;

  const [docs, setDocs] = useState<LearnerDocument[]>([]);
  const [docTypes, setDocTypes] = useState<DocumentTypeConfig[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const pageSize = 10;

  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<DocumentStatus | ''>('');
  const [typeFilter, setTypeFilter] = useState('');

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [rejectTarget, setRejectTarget] = useState<LearnerDocument | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  const [typeModalOpen, setTypeModalOpen] = useState(false);
  const [newType, setNewType] = useState({
    code: '',
    label: '',
    description: '',
    is_required: false,
    max_size_mb: '10',
  });

  const fetchData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [docRes, typesRes] = await Promise.all([
        studentEnrollmentService.listAllDocuments({
          page,
          page_size: pageSize,
          status: statusFilter,
          document_type_id: typeFilter || undefined,
          search: searchTerm,
        }),
        studentEnrollmentService.listDocumentTypes(isAdmin),
      ]);
      setDocs(docRes.items);
      setTotal(docRes.total);
      setDocTypes(typesRes);
    } catch (err) {
      setError((err as NormalizedApiError).message || 'Could not load documents.');
    } finally {
      setIsLoading(false);
    }
  }, [page, pageSize, statusFilter, typeFilter, searchTerm, isAdmin]);

  useEffect(() => {
    void fetchData();
  }, [fetchData]);

  const handleVerify = async (doc: LearnerDocument) => {
    try {
      await studentEnrollmentService.updateDocumentStatus(doc.id, {status: 'verified'});
      setFeedback(`Verified ${doc.document_type_label} for ${doc.learner_name}.`);
      await fetchData();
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
      setFeedback('Document marked as rejected.');
      await fetchData();
    } catch (err) {
      setError((err as NormalizedApiError).message || 'Could not reject document.');
    }
  };

  const handleAddType = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await studentEnrollmentService.createDocumentType({
        code: newType.code.trim().toLowerCase(),
        label: newType.label.trim(),
        description: newType.description.trim() || null,
        is_required: newType.is_required,
        max_size_mb: Number(newType.max_size_mb) || 10,
      });
      setTypeModalOpen(false);
      setNewType({code: '', label: '', description: '', is_required: false, max_size_mb: '10'});
      setFeedback('Added new document type.');
      await fetchData();
    } catch (err) {
      setError((err as NormalizedApiError).message || 'Could not add document type.');
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  const columns = [
    {
      key: 'learner',
      header: 'Learner',
      render: (row: LearnerDocument) => (
        <div>
          <Link
            to={`/office-staff/learners/${row.learner_id}`}
            className="font-medium text-[#48235C] hover:text-[#6E3481] hover:underline"
          >
            {row.learner_name}
          </Link>
          <p className="font-mono text-xs text-[#6E5780]">{row.learner_code}</p>
        </div>
      ),
    },
    {
      key: 'doc',
      header: 'Document',
      render: (row: LearnerDocument) => (
        <div className="text-xs space-y-0.5">
          <p className="font-medium text-[#2A1438]">{row.document_type_label}</p>
          <p className="text-[#6E5780]">
            {row.original_filename} · {formatBytes(row.file_size_bytes)}
          </p>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row: LearnerDocument) => {
        const meta = DOCUMENT_STATUS_META[row.status];
        return <StatusIndicator label={meta.label} tone={meta.tone} />;
      },
    },
    {
      key: 'uploaded',
      header: 'Uploaded',
      render: (row: LearnerDocument) => (
        <span className="text-xs text-[#5F4770]">{formatUtcDateTime(row.uploaded_at)}</span>
      ),
    },
    {
      key: 'actions',
      header: '',
      align: 'right' as const,
      render: (row: LearnerDocument) => (
        <div className="flex items-center justify-end gap-1.5">
          <Button
            variant="outline"
            size="sm"
            leftIcon={<Download className="h-3.5 w-3.5" />}
            onClick={() =>
              void studentEnrollmentService.downloadDocument(row.id, row.original_filename)
            }
          >
            Download
          </Button>
          {row.status !== 'verified' && (
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}
              onClick={() => void handleVerify(row)}
            >
              Verify
            </Button>
          )}
          {row.status !== 'rejected' && (
            <Button
              variant="ghost"
              size="sm"
              leftIcon={<XCircle className="h-3.5 w-3.5" />}
              onClick={() => {
                setRejectTarget(row);
                setRejectReason('');
              }}
            >
              Reject
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        meta="Private Document Storage · /api/v1/documents"
        title="Learner Documents"
        description="Verify identity proofs, address proofs, photographs, and learner's licences stored securely outside PostgreSQL."
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void fetchData()}
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
            >
              Refresh
            </Button>
            {isAdmin && (
              <Button
                size="sm"
                leftIcon={<Plus className="h-3.5 w-3.5" />}
                onClick={() => setTypeModalOpen(true)}
              >
                Add document type
              </Button>
            )}
          </>
        }
      />

      {feedback && (
        <div
          className="flex items-center justify-between rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] px-4 py-2.5 text-xs text-[#166534]"
          role="status"
        >
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback(null)} className="underline cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      <Card padding="none" className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-[#EFE7F5] p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="w-full sm:max-w-xs">
            <Input
              placeholder="Search learner, filename, number..."
              value={searchTerm}
              onChange={(e) => {
                setPage(1);
                setSearchTerm(e.target.value);
              }}
              leftAdornment={<Search className="h-4 w-4" />}
            />
          </div>
          <div className="flex flex-wrap gap-2.5">
            <div className="w-40">
              <Select
                aria-label="Filter by status"
                value={statusFilter}
                options={[{label: 'All statuses', value: ''}, ...DOCUMENT_STATUS_OPTIONS]}
                onChange={(e) => {
                  setPage(1);
                  setStatusFilter(e.target.value as DocumentStatus | '');
                }}
              />
            </div>
            <div className="w-48">
              <Select
                aria-label="Filter by document type"
                value={typeFilter}
                options={[
                  {label: 'All document types', value: ''},
                  ...docTypes.map((t) => ({label: t.label, value: t.id})),
                ]}
                onChange={(e) => {
                  setPage(1);
                  setTypeFilter(e.target.value);
                }}
              />
            </div>
          </div>
        </div>

        {error ? (
          <div className="p-6">
            <ErrorState message={error} onRetry={() => void fetchData()} />
          </div>
        ) : (
          <DataTable
            columns={columns}
            data={docs}
            rowKey={(row) => row.id}
            isLoading={isLoading}
            emptyTitle="No documents uploaded"
            emptyDescription="Documents uploaded by learners or office staff will appear here for verification."
          />
        )}

        <div className="flex items-center justify-between border-t border-[#EFE7F5] bg-[#FAF7FC] px-4 py-3 text-xs text-[#5F4770]">
          <span className="tabular-nums">
            Showing {docs.length} of {total} documents
          </span>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1 || isLoading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Previous
            </Button>
            <span className="font-mono tabular-nums px-1">
              {page} / {totalPages}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= totalPages || isLoading}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              Next
            </Button>
          </div>
        </div>
      </Card>

      <Modal
        isOpen={Boolean(rejectTarget)}
        onClose={() => setRejectTarget(null)}
        title="Reject document"
        footer={
          <>
            <Button variant="outline" onClick={() => setRejectTarget(null)}>Cancel</Button>
            <Button type="submit" form="reject-queue-form" variant="danger">Reject</Button>
          </>
        }
      >
        <form id="reject-queue-form" onSubmit={handleReject} className="space-y-3">
          <textarea
            required
            rows={3}
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            className="w-full rounded-lg border border-[#D8C7E5] px-3.5 py-2 text-sm text-[#2A1438]"
            placeholder="Reason for rejection..."
          />
        </form>
      </Modal>

      <Modal
        isOpen={typeModalOpen}
        onClose={() => setTypeModalOpen(false)}
        title="Add configurable document type"
        footer={
          <>
            <Button variant="outline" onClick={() => setTypeModalOpen(false)}>Cancel</Button>
            <Button type="submit" form="add-doctype-form">Add type</Button>
          </>
        }
      >
        <form id="add-doctype-form" onSubmit={handleAddType} className="space-y-4">
          <Input
            label="Code"
            required
            pattern="[a-z0-9_]+"
            value={newType.code}
            onChange={(e) => setNewType((t) => ({...t, code: e.target.value}))}
            placeholder="medical_certificate"
          />
          <Input
            label="Display label"
            required
            value={newType.label}
            onChange={(e) => setNewType((t) => ({...t, label: e.target.value}))}
            placeholder="Medical Certificate"
          />
          <Input
            label="Description"
            value={newType.description}
            onChange={(e) => setNewType((t) => ({...t, description: e.target.value}))}
          />
          <Input
            label="Max file size (MB)"
            type="number"
            min={1}
            max={25}
            value={newType.max_size_mb}
            onChange={(e) => setNewType((t) => ({...t, max_size_mb: e.target.value}))}
          />
          <label className="inline-flex items-center gap-2 text-xs text-[#3A1B4C] cursor-pointer">
            <input
              type="checkbox"
              checked={newType.is_required}
              onChange={(e) => setNewType((t) => ({...t, is_required: e.target.checked}))}
            />
            Required for enrollment
          </label>
        </form>
      </Modal>
    </div>
  );
}
