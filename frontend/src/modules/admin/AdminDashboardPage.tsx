import {useState} from 'react';
import {Link} from 'react-router-dom';
import {
  ArrowRight,
  CalendarClock,
  CarFront,
  CreditCard,
  GraduationCap,
  UserPlus,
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
  ADMIN_DEMO_ACTIVITY,
  ADMIN_DEMO_KPIS,
  ADMIN_DEMO_UPCOMING_LESSONS,
  ADMIN_DEMO_WEEKLY_LESSONS,
  type DemoLessonRow,
} from './mockData';

const KPI_ICONS = [
  <Users key="users" className="h-4 w-4" />,
  <CarFront key="car" className="h-4 w-4" />,
  <CalendarClock key="cal" className="h-4 w-4" />,
  <CreditCard key="pay" className="h-4 w-4" />,
];

export function AdminDashboardPage() {
  const {user} = useAuth();
  const [placeholderAction, setPlaceholderAction] = useState<string | null>(null);

  const maxWeekly = Math.max(...ADMIN_DEMO_WEEKLY_LESSONS.map((d) => d.count));

  const lessonColumns = [
    {
      key: 'time',
      header: 'Time',
      render: (row: DemoLessonRow) => (
        <span className="font-mono text-xs text-[#48235C] tabular-nums">{row.time}</span>
      ),
    },
    {
      key: 'learner',
      header: 'Learner',
      render: (row: DemoLessonRow) => <span className="font-medium text-[#2A1438]">{row.learner}</span>,
    },
    {
      key: 'instructor',
      header: 'Instructor',
      render: (row: DemoLessonRow) => <span className="text-[#5F4770]">{row.instructor}</span>,
    },
    {
      key: 'type',
      header: 'Session',
      render: (row: DemoLessonRow) => <span className="text-[#5F4770]">{row.sessionType}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      align: 'right' as const,
      render: (row: DemoLessonRow) => (
        <StatusIndicator
          label={row.status}
          tone={row.status === 'Confirmed' ? 'success' : 'warning'}
        />
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        meta="Developer 1 · Admin / Owner Module"
        title={`Welcome back, ${user?.full_name.split(' ')[0] ?? 'Owner'}`}
        description="Executive overview of driving school learners, instructors, upcoming lessons, and operational activity."
        actions={
          <>
            <Link to="/admin/users">
              <Button size="sm" leftIcon={<UserPlus className="h-3.5 w-3.5" />}>
                Manage accounts
              </Button>
            </Link>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setPlaceholderAction('Create Course Package')}
              leftIcon={<GraduationCap className="h-3.5 w-3.5" />}
            >
              Add course
            </Button>
          </>
        }
      />

      <DemoDataNotice moduleLabel="Admin / Owner Overview" />

      {/* KPI Row */}
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Key business statistics">
        {ADMIN_DEMO_KPIS.map((kpi, idx) => (
          <StatCard
            key={kpi.label}
            label={kpi.label}
            value={kpi.value}
            detail={kpi.detail}
            icon={KPI_ICONS[idx]}
          />
        ))}
      </section>

      {/* Main grid: Operational Volume + Quick Actions */}
      <div className="grid gap-6 lg:grid-cols-3">
        <SummaryCard
          title="Weekly Lesson Volume"
          subtitle="Illustrative lesson distribution across training days (Demo data)"
          className="lg:col-span-2"
        >
          <div className="grid grid-cols-6 gap-3 items-end h-44 pt-4">
            {ADMIN_DEMO_WEEKLY_LESSONS.map((item) => {
              const heightPct = Math.round((item.count / maxWeekly) * 100);
              return (
                <div key={item.day} className="flex flex-col items-center gap-2 h-full justify-end">
                  <span className="font-mono text-xs font-medium text-[#48235C] tabular-nums">
                    {item.count}
                  </span>
                  <div className="w-full max-w-[46px] rounded-t-md bg-[#EFE7F5] h-full flex items-end overflow-hidden">
                    <div
                      className="w-full rounded-t-md bg-gradient-to-t from-[#6E3481] to-[#A569BD] transition-opacity duration-150 hover:opacity-90"
                      style={{height: `${heightPct}%`}}
                    />
                  </div>
                  <span className="text-xs font-medium text-[#6E5780]">{item.day}</span>
                </div>
              );
            })}
          </div>
        </SummaryCard>

        <SummaryCard
          title="Quick Actions"
          subtitle="Foundation navigation and planned workflows"
        >
          <div className="divide-y divide-[#EFE7F5]">
            <Link
              to="/admin/users"
              className="flex items-center justify-between py-3 first:pt-0 text-sm font-medium text-[#2A1438] hover:text-[#6E3481] transition-colors"
            >
              <span>Provision role accounts (Live)</span>
              <ArrowRight className="h-4 w-4 text-[#A569BD]" />
            </Link>
            <button
              type="button"
              onClick={() => setPlaceholderAction('Instructor Allocation')}
              className="flex w-full items-center justify-between py-3 text-left text-sm text-[#4C365C] hover:text-[#6E3481] transition-colors cursor-pointer"
            >
              <span>Assign instructor (Planned)</span>
              <ArrowRight className="h-4 w-4 text-[#C5A9D6]" />
            </button>
            <button
              type="button"
              onClick={() => setPlaceholderAction('Fee Package Setup')}
              className="flex w-full items-center justify-between py-3 text-left text-sm text-[#4C365C] hover:text-[#6E3481] transition-colors cursor-pointer"
            >
              <span>Configure courses (Planned)</span>
              <ArrowRight className="h-4 w-4 text-[#C5A9D6]" />
            </button>
            <Link
              to="/account"
              className="flex items-center justify-between py-3 last:pb-0 text-sm text-[#4C365C] hover:text-[#6E3481] transition-colors"
            >
              <span>Check API &amp; DB health (Live)</span>
              <ArrowRight className="h-4 w-4 text-[#A569BD]" />
            </Link>
          </div>
        </SummaryCard>
      </div>

      {/* Upcoming Lessons Table + Recent Activity */}
      <div className="grid gap-6 lg:grid-cols-3">
        <SummaryCard
          title="Upcoming Lessons"
          subtitle="Sample preview schedule · Not stored in database"
          className="lg:col-span-2"
        >
          <div className="-mx-5 -mb-5">
            <DataTable
              columns={lessonColumns}
              data={ADMIN_DEMO_UPCOMING_LESSONS}
              rowKey={(row) => row.id}
            />
          </div>
        </SummaryCard>

        <SummaryCard
          title="Recent Activity"
          subtitle="Illustrative audit feed"
        >
          <div className="divide-y divide-[#EFE7F5]">
            {ADMIN_DEMO_ACTIVITY.map((entry) => (
              <div key={entry.id} className="py-3 first:pt-0 last:pb-0">
                <p className="text-sm font-medium text-[#2A1438]">{entry.title}</p>
                <p className="mt-0.5 text-xs text-[#5F4770] leading-relaxed">{entry.detail}</p>
                <p className="mt-1 text-[11px] text-[#8E7AA0]">{entry.timestamp}</p>
              </div>
            ))}
          </div>
        </SummaryCard>
      </div>

      {/* Empty state showcase for unbuilt operational reports */}
      <SummaryCard
        title="Branch & Fleet Summaries"
        subtitle="Connect live fleet and branch tables inside backend/app/modules/admin"
      >
        <EmptyState
          title="No fleet records connected yet"
          description="Training vehicles, branch locations, and compliance expiries are intentionally deferred to future Admin module development."
          action={
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setPlaceholderAction('Vehicle & Fleet Registry')}
            >
              View module scope
            </Button>
          }
        />
      </SummaryCard>

      <Modal
        isOpen={Boolean(placeholderAction)}
        onClose={() => setPlaceholderAction(null)}
        title={placeholderAction ?? 'Planned workflow'}
        description="Placeholder action · Not yet implemented"
        footer={
          <Button size="sm" onClick={() => setPlaceholderAction(null)}>
            Got it
          </Button>
        }
      >
        <p className="text-sm leading-relaxed text-[#4C365C]">
          This action is a UI placeholder in the initial FirstGear foundation. Developer 1 owns the
          Admin / Owner module under{' '}
          <code className="font-mono text-xs text-[#6E3481]">frontend/src/modules/admin</code> and{' '}
          <code className="font-mono text-xs text-[#6E3481]">backend/app/modules/admin</code>.
        </p>
      </Modal>
    </div>
  );
}
