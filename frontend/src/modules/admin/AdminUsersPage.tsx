import {useCallback, useEffect, useState, type FormEvent} from 'react';
import {AlertCircle, CheckCircle2, Plus, RefreshCw, Search} from 'lucide-react';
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
import {ROLE_METADATA} from '../../config/roles';
import {usersService} from '../../services/usersService';
import type {NormalizedApiError} from '../../types/api';
import {UserRole, type UserSummary} from '../../types/auth';
import {formatUtcDateTime, shortenUuid} from '../../utils/format';

const ROLE_FILTER_OPTIONS = [
  {label: 'All roles', value: ''},
  {label: 'Admin / Owner', value: UserRole.ADMIN_OWNER},
  {label: 'Office Staff', value: UserRole.OFFICE_STAFF},
  {label: 'Instructor', value: UserRole.INSTRUCTOR},
  {label: 'Learner / Parent', value: UserRole.LEARNER_PARENT},
];

const ROLE_CREATE_OPTIONS = ROLE_FILTER_OPTIONS.filter((o) => o.value !== '');

export function AdminUsersPage() {
  const [users, setUsers] = useState<UserSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const pageSize = 10;

  const [roleFilter, setRoleFilter] = useState<UserRole | ''>('');
  const [searchTerm, setSearchTerm] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Create modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [newFullName, setNewFullName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole] = useState<UserRole>(UserRole.OFFICE_STAFF);
  const [isCreating, setIsCreating] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const fetchUsers = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await usersService.listUsers({
        page,
        page_size: pageSize,
        role: roleFilter,
        search: searchTerm,
      });
      setUsers(data.items);
      setTotal(data.total);
    } catch (err) {
      const normalized = err as NormalizedApiError;
      setError(normalized.message || 'Could not load user accounts.');
    } finally {
      setIsLoading(false);
    }
  }, [page, pageSize, roleFilter, searchTerm]);

  useEffect(() => {
    void fetchUsers();
  }, [fetchUsers]);

  const handleCreateUser = async (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);
    setIsCreating(true);
    try {
      const created = await usersService.createUser({
        full_name: newFullName.trim(),
        email: newEmail.trim(),
        password: newPassword,
        role: newRole,
      });
      setIsModalOpen(false);
      setNewFullName('');
      setNewEmail('');
      setNewPassword('');
      setFeedback(`Created ${ROLE_METADATA[created.role].label} account for ${created.email}.`);
      setPage(1);
      await fetchUsers();
    } catch (err) {
      const normalized = err as NormalizedApiError;
      setFormError(normalized.message || 'Unable to create user account.');
    } finally {
      setIsCreating(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  const columns = [
    {
      key: 'name',
      header: 'Account',
      render: (row: UserSummary) => (
        <div className="min-w-0">
          <p className="font-medium text-[#2A1438] truncate">{row.full_name}</p>
          <p className="text-xs text-[#6E5780] truncate">{row.email}</p>
        </div>
      ),
    },
    {
      key: 'role',
      header: 'Role',
      render: (row: UserSummary) => (
        <span className="text-sm font-medium text-[#6E3481]">{row.role_label}</span>
      ),
    },
    {
      key: 'id',
      header: 'UUID',
      render: (row: UserSummary) => (
        <span className="font-mono text-xs text-[#6E5780]">{shortenUuid(row.id)}</span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row: UserSummary) => (
        <StatusIndicator
          label={row.is_active ? 'Active' : 'Inactive'}
          tone={row.is_active ? 'success' : 'error'}
        />
      ),
    },
    {
      key: 'last_login',
      header: 'Last sign-in',
      align: 'right' as const,
      render: (row: UserSummary) => (
        <span className="text-xs text-[#5F4770] tabular-nums">
          {formatUtcDateTime(row.last_login_at)}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        meta="Live Backend Endpoint · GET / POST /api/v1/admin/users"
        title="User Accounts"
        description="View active FirstGear accounts and create Office Staff, Instructor, or shared Learner/Parent accounts to verify role-based access."
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void fetchUsers()}
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
            >
              Refresh
            </Button>
            <Button
              size="sm"
              onClick={() => {
                setFormError(null);
                setIsModalOpen(true);
              }}
              leftIcon={<Plus className="h-3.5 w-3.5" />}
            >
              Create account
            </Button>
          </>
        }
      />

      {feedback && (
        <div
          className="flex items-center justify-between gap-3 rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] px-4 py-2.5 text-xs text-[#166534]"
          role="status"
        >
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {feedback}
          </span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="font-medium underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      <Card padding="none" className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-[#EFE7F5] p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="w-full sm:max-w-xs">
            <Input
              placeholder="Search by name or email..."
              value={searchTerm}
              onChange={(e) => {
                setPage(1);
                setSearchTerm(e.target.value);
              }}
              leftAdornment={<Search className="h-4 w-4" />}
            />
          </div>
          <div className="w-full sm:w-48">
            <Select
              aria-label="Filter by role"
              value={roleFilter}
              options={ROLE_FILTER_OPTIONS}
              onChange={(e) => {
                setPage(1);
                setRoleFilter(e.target.value as UserRole | '');
              }}
            />
          </div>
        </div>

        {error ? (
          <div className="p-6">
            <ErrorState message={error} onRetry={() => void fetchUsers()} />
          </div>
        ) : (
          <DataTable
            columns={columns}
            data={users}
            rowKey={(row) => row.id}
            isLoading={isLoading}
            emptyTitle="No matching accounts"
            emptyDescription="Adjust your search filter or create a new account to test another role."
          />
        )}

        <div className="flex items-center justify-between border-t border-[#EFE7F5] bg-[#FAF7FC] px-4 py-3 text-xs text-[#5F4770]">
          <span className="tabular-nums">
            Showing {users.length} of {total} accounts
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
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title="Create FirstGear account"
        description="Accounts are hashed and created via the backend API."
        footer={
          <>
            <Button variant="outline" onClick={() => setIsModalOpen(false)} disabled={isCreating}>
              Cancel
            </Button>
            <Button type="submit" form="create-user-form" isLoading={isCreating}>
              Create account
            </Button>
          </>
        }
      >
        <form id="create-user-form" onSubmit={handleCreateUser} className="space-y-4">
          {formError && (
            <div className="flex items-start gap-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2.5 text-xs text-[#991B1B]">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{formError}</span>
            </div>
          )}
          <Input
            label="Full name"
            required
            minLength={2}
            value={newFullName}
            onChange={(e) => setNewFullName(e.target.value)}
            placeholder="Jordan Lee"
          />
          <Input
            label="Email address"
            type="email"
            required
            value={newEmail}
            onChange={(e) => setNewEmail(e.target.value)}
            placeholder="jordan@drivingschool.com"
          />
          <Select
            label="Role"
            value={newRole}
            options={ROLE_CREATE_OPTIONS}
            onChange={(e) => setNewRole(e.target.value as UserRole)}
            helperText="Learner and Parent share one single role, account, and dashboard."
          />
          <Input
            label="Temporary password"
            type="password"
            required
            minLength={8}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="Minimum 8 characters"
          />
        </form>
      </Modal>
    </div>
  );
}
