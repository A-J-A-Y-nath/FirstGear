import {RefreshCw} from 'lucide-react';
import {useAuth} from '../auth/useAuth';
import {
  Button,
  PageHeader,
  StatusIndicator,
  SummaryCard,
} from '../components/ui';
import {useHealthStatus} from '../hooks/useHealthStatus';
import {formatUtcDateTime} from '../utils/format';

export function AccountPage() {
  const {user} = useAuth();
  const {result, isLoading, refresh} = useHealthStatus(true);

  if (!user) return null;

  return (
    <div className="space-y-6">
      <PageHeader
        meta="Shared Foundation · Authenticated Session"
        title="Account & System Health"
        description="View your authenticated profile details returned by /api/v1/auth/me and verify live API and PostgreSQL connectivity."
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={() => void refresh()}
            isLoading={isLoading}
            leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
          >
            Run health check
          </Button>
        }
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <SummaryCard
          title="Authenticated Profile"
          subtitle="Retrieved directly from the backend authentication endpoint"
        >
          <dl className="divide-y divide-[#EFE7F5] text-sm">
            <div className="flex flex-col sm:flex-row sm:justify-between gap-1 py-3 first:pt-0">
              <dt className="text-[#6E5780]">Full name</dt>
              <dd className="font-medium text-[#2A1438]">{user.full_name}</dd>
            </div>
            <div className="flex flex-col sm:flex-row sm:justify-between gap-1 py-3">
              <dt className="text-[#6E5780]">Email address</dt>
              <dd className="font-medium text-[#2A1438]">{user.email}</dd>
            </div>
            <div className="flex flex-col sm:flex-row sm:justify-between gap-1 py-3">
              <dt className="text-[#6E5780]">Assigned role</dt>
              <dd className="font-medium text-[#6E3481]">
                {user.role_label}{' '}
                <span className="font-mono text-xs text-[#7E668F]">({user.role})</span>
              </dd>
            </div>
            <div className="flex flex-col sm:flex-row sm:justify-between gap-1 py-3">
              <dt className="text-[#6E5780]">Account ID (UUID)</dt>
              <dd className="font-mono text-xs text-[#48235C] break-all">{user.id}</dd>
            </div>
            <div className="flex flex-col sm:flex-row sm:justify-between gap-1 py-3">
              <dt className="text-[#6E5780]">Account status</dt>
              <dd>
                <StatusIndicator
                  label={user.is_active ? 'Active' : 'Inactive'}
                  tone={user.is_active ? 'success' : 'error'}
                />
              </dd>
            </div>
            <div className="flex flex-col sm:flex-row sm:justify-between gap-1 py-3">
              <dt className="text-[#6E5780]">Last sign-in (local time)</dt>
              <dd className="text-[#2A1438] tabular-nums">{formatUtcDateTime(user.last_login_at)}</dd>
            </div>
            <div className="flex flex-col sm:flex-row sm:justify-between gap-1 py-3 last:pb-0">
              <dt className="text-[#6E5780]">Created (local time)</dt>
              <dd className="text-[#2A1438] tabular-nums">{formatUtcDateTime(user.created_at)}</dd>
            </div>
          </dl>
        </SummaryCard>

        <div className="space-y-6">
          <SummaryCard
            title="Live Service Connectivity"
            subtitle={
              result?.checkedAt
                ? `Last checked ${formatUtcDateTime(result.checkedAt)}`
                : 'Checking endpoints...'
            }
          >
            <div className="divide-y divide-[#EFE7F5] text-sm">
              <div className="py-3 first:pt-0 flex items-center justify-between gap-4">
                <div>
                  <p className="font-medium text-[#2A1438]">API Service</p>
                  <p className="text-xs text-[#6E5780] font-mono">GET /api/v1/health</p>
                </div>
                <StatusIndicator
                  label={result?.apiReachable ? 'Reachable' : 'Unreachable'}
                  tone={result?.apiReachable ? 'success' : 'error'}
                />
              </div>

              <div className="py-3 flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="font-medium text-[#2A1438]">PostgreSQL Database</p>
                  <p className="text-xs text-[#6E5780] font-mono">GET /api/v1/health/db</p>
                  {result?.db?.detail && (
                    <p className="mt-1.5 text-xs leading-relaxed text-[#5F4770]">
                      {result.db.detail}
                    </p>
                  )}
                </div>
                <StatusIndicator
                  label={result?.dbConnected ? 'Connected' : 'Not connected'}
                  tone={result?.dbConnected ? 'success' : 'warning'}
                />
              </div>

              {result?.api && (
                <div className="py-3 last:pb-0 flex items-center justify-between gap-4 text-xs text-[#6E5780]">
                  <span>Active API adapter</span>
                  <span className="font-medium text-[#48235C]">{result.api.service}</span>
                </div>
              )}
            </div>
          </SummaryCard>

          <SummaryCard
            title="Granted Role Permissions"
            subtitle="Centralized permissions resolved from the backend role matrix"
          >
            <div className="flex flex-wrap gap-x-4 gap-y-2 text-xs font-mono text-[#48235C]">
              {user.permissions.map((perm) => (
                <span key={perm}>{perm}</span>
              ))}
            </div>
          </SummaryCard>
        </div>
      </div>
    </div>
  );
}
