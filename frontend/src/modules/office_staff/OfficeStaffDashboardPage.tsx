import {useState} from 'react';
import {
  ArrowRight,
  CalendarClock,
  ClipboardList,
  CreditCard,
  MessageSquareText,
  UserPlus,
} from 'lucide-react';
import {useAuth} from '../../auth/useAuth';
import {
  Button,
  DataTable,
  DemoDataNotice,
  EmptyState,
  Modal,
  PageHeader,
  StatCard,
  StatusIndicator,
  SummaryCard,
} from '../../components/ui';
import {
  STAFF_DEMO_ACTIVITY,
  STAFF_DEMO_ENQUIRIES,
  STAFF_DEMO_KPIS,
  type DemoEnquiryRow,
} from './mockData';

const KPI_ICONS = [
  <ClipboardList key="reg" className="h-4 w-4" />,
  <MessageSquareText key="enq" className="h-4 w-4" />,
  <CalendarClock key="bk" className="h-4 w-4" />,
  <CreditCard key="pay" className="h-4 w-4" />,
];

export function OfficeStaffDashboardPage() {
  const {user} = useAuth();
  const [placeholderAction, setPlaceholderAction] = useState<string | null>(null);

  const columns = [
    {
      key: 'contact',
      header: 'Enquiry Contact',
      render: (row: DemoEnquiryRow) => <span className="font-medium text-[#2A1438]">{row.contact}</span>,
    },
    {
      key: 'interest',
      header: 'Course Interest',
      render: (row: DemoEnquiryRow) => <span className="text-[#5F4770]">{row.interest}</span>,
    },
    {
      key: 'received',
      header: 'Received',
      render: (row: DemoEnquiryRow) => (
        <span className="text-xs text-[#6E5780] tabular-nums">{row.received}</span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      align: 'right' as const,
      render: (row: DemoEnquiryRow) => (
        <StatusIndicator
          label={row.status}
          tone={row.status === 'Scheduled' ? 'success' : 'warning'}
        />
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        meta="Developer 2 · Office Staff Module"
        title={`Good day, ${user?.full_name.split(' ')[0] ?? 'Team'}`}
        description="Front-desk summary covering learner registrations, incoming enquiries, bookings, payments, and daily administrative tasks."
        actions={
          <>
            <Button
              size="sm"
              leftIcon={<UserPlus className="h-3.5 w-3.5" />}
              onClick={() => setPlaceholderAction('New Registration Intake')}
            >
              New registration
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setPlaceholderAction('Log Enquiry')}
            >
              Log enquiry
            </Button>
          </>
        }
      />

      <DemoDataNotice moduleLabel="Office Staff Operations" />

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {STAFF_DEMO_KPIS.map((kpi, idx) => (
          <StatCard
            key={kpi.label}
            label={kpi.label}
            value={kpi.value}
            detail={kpi.detail}
            icon={KPI_ICONS[idx]}
          />
        ))}
      </section>

      <div className="grid gap-6 lg:grid-cols-3">
        <SummaryCard
          title="Recent Enquiries"
          subtitle="Sample intake queue · Demonstration data"
          className="lg:col-span-2"
        >
          <div className="-mx-5 -mb-5">
            <DataTable
              columns={columns}
              data={STAFF_DEMO_ENQUIRIES}
              rowKey={(row) => row.id}
            />
          </div>
        </SummaryCard>

        <SummaryCard
          title="Front-Desk Actions"
          subtitle="Placeholder workflow triggers"
        >
          <div className="divide-y divide-[#EFE7F5]">
            {['Schedule lesson booking', 'Record fee payment', 'Verify learner documents'].map((label) => (
              <button
                key={label}
                type="button"
                onClick={() => setPlaceholderAction(label)}
                className="flex w-full items-center justify-between py-3 first:pt-0 last:pb-0 text-left text-sm text-[#4C365C] hover:text-[#6E3481] transition-colors cursor-pointer"
              >
                <span>{label}</span>
                <ArrowRight className="h-4 w-4 text-[#C5A9D6]" />
              </button>
            ))}
          </div>
        </SummaryCard>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <SummaryCard title="Administrative Activity" subtitle="Illustrative shift updates">
          <div className="divide-y divide-[#EFE7F5]">
            {STAFF_DEMO_ACTIVITY.map((entry) => (
              <div key={entry.id} className="py-3 first:pt-0 last:pb-0">
                <p className="text-sm font-medium text-[#2A1438]">{entry.title}</p>
                <p className="mt-0.5 text-xs text-[#5F4770]">{entry.detail}</p>
                <p className="mt-1 text-[11px] text-[#8E7AA0]">{entry.time}</p>
              </div>
            ))}
          </div>
        </SummaryCard>

        <SummaryCard title="Payment Queue" subtitle="Awaiting backend integration">
          <EmptyState
            title="No live payment records"
            description="Receipt generation, pending balance lists, and fee reconciliation will be implemented inside the Office Staff module."
          />
        </SummaryCard>
      </div>

      <Modal
        isOpen={Boolean(placeholderAction)}
        onClose={() => setPlaceholderAction(null)}
        title={placeholderAction ?? 'Planned workflow'}
        description="Placeholder action · Not yet implemented"
        footer={
          <Button size="sm" onClick={() => setPlaceholderAction(null)}>
            Close
          </Button>
        }
      >
        <p className="text-sm leading-relaxed text-[#4C365C]">
          This front-desk workflow is reserved for Developer 2 inside{' '}
          <code className="font-mono text-xs text-[#6E3481]">frontend/src/modules/office_staff</code>{' '}
          and{' '}
          <code className="font-mono text-xs text-[#6E3481]">backend/app/modules/office_staff</code>.
        </p>
      </Modal>
    </div>
  );
}
