import {useState} from 'react';
import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Clock3,
  Users,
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
  INSTRUCTOR_DEMO_KPIS,
  INSTRUCTOR_DEMO_TODAY,
  type DemoScheduleSlot,
} from './mockData';

const KPI_ICONS = [
  <Users key="u" className="h-4 w-4" />,
  <Clock3 key="c" className="h-4 w-4" />,
  <CalendarClock key="cal" className="h-4 w-4" />,
  <CheckCircle2 key="ok" className="h-4 w-4" />,
];

export function InstructorDashboardPage() {
  const {user} = useAuth();
  const [placeholderAction, setPlaceholderAction] = useState<string | null>(null);

  const columns = [
    {
      key: 'time',
      header: 'Time',
      render: (row: DemoScheduleSlot) => (
        <span className="font-mono text-xs text-[#48235C] tabular-nums">{row.time}</span>
      ),
    },
    {
      key: 'learner',
      header: 'Learner',
      render: (row: DemoScheduleSlot) => <span className="font-medium text-[#2A1438]">{row.learner}</span>,
    },
    {
      key: 'focus',
      header: 'Lesson Focus',
      render: (row: DemoScheduleSlot) => <span className="text-[#5F4770]">{row.focus}</span>,
    },
    {
      key: 'pickup',
      header: 'Pickup',
      render: (row: DemoScheduleSlot) => <span className="text-[#6E5780]">{row.pickup}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      align: 'right' as const,
      render: (row: DemoScheduleSlot) => (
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
        meta="Developer 3 · Instructor Module"
        title={`Ready for today, ${user?.full_name.split(' ')[0] ?? 'Instructor'}`}
        description="Overview of assigned learners, today’s lesson schedule, upcoming sessions, and quick log placeholders."
        actions={
          <>
            <Button
              size="sm"
              leftIcon={<ClipboardCheck className="h-3.5 w-3.5" />}
              onClick={() => setPlaceholderAction('Log Lesson Summary')}
            >
              Log lesson
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setPlaceholderAction('Update Availability')}
            >
              Set availability
            </Button>
          </>
        }
      />

      <DemoDataNotice moduleLabel="Instructor Workspace" />

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {INSTRUCTOR_DEMO_KPIS.map((kpi, idx) => (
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
          title="Today’s Schedule"
          subtitle="Illustrative session roster · Demonstration data"
          className="lg:col-span-2"
        >
          <div className="-mx-5 -mb-5">
            <DataTable
              columns={columns}
              data={INSTRUCTOR_DEMO_TODAY}
              rowKey={(row) => row.id}
            />
          </div>
        </SummaryCard>

        <SummaryCard title="Instructor Quick Actions" subtitle="Planned module actions">
          <div className="divide-y divide-[#EFE7F5]">
            {['Record attendance', 'Add skill feedback note', 'View upcoming week'].map((label) => (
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

      <SummaryCard
        title="Assigned Learner Notes"
        subtitle="Connects to Instructor evaluation records once implemented"
      >
        <EmptyState
          title="No learner progress notes recorded yet"
          description="Session feedback, road-test readiness checklists, and hours completed will populate here when Developer 3 completes the Instructor module."
        />
      </SummaryCard>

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
          This instructor action is reserved for Developer 3 inside{' '}
          <code className="font-mono text-xs text-[#6E3481]">frontend/src/modules/instructor</code>{' '}
          and{' '}
          <code className="font-mono text-xs text-[#6E3481]">backend/app/modules/instructor</code>.
        </p>
      </Modal>
    </div>
  );
}
