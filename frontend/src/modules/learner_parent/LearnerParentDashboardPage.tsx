import {useState} from 'react';
import {
  ArrowRight,
  CalendarClock,
  Clock3,
  CreditCard,
  GraduationCap,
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
  LEARNER_DEMO_KPIS,
  LEARNER_DEMO_LESSONS,
  LEARNER_DEMO_SKILLS,
  type DemoLearnerLesson,
} from './mockData';

const KPI_ICONS = [
  <GraduationCap key="g" className="h-4 w-4" />,
  <Clock3 key="c" className="h-4 w-4" />,
  <CalendarClock key="cal" className="h-4 w-4" />,
  <CreditCard key="p" className="h-4 w-4" />,
];

/**
 * Shared Learner / Parent Dashboard.
 * Intentionally uses ONE account, ONE login, ONE permission set, and ONE dashboard.
 */
export function LearnerParentDashboardPage() {
  const {user} = useAuth();
  const [placeholderAction, setPlaceholderAction] = useState<string | null>(null);

  const columns = [
    {
      key: 'date',
      header: 'Date',
      render: (row: DemoLearnerLesson) => <span className="font-medium text-[#2A1438]">{row.date}</span>,
    },
    {
      key: 'time',
      header: 'Time',
      render: (row: DemoLearnerLesson) => (
        <span className="font-mono text-xs text-[#48235C] tabular-nums">{row.time}</span>
      ),
    },
    {
      key: 'topic',
      header: 'Topic',
      render: (row: DemoLearnerLesson) => <span className="text-[#5F4770]">{row.topic}</span>,
    },
    {
      key: 'instructor',
      header: 'Instructor',
      render: (row: DemoLearnerLesson) => <span className="text-[#6E5780]">{row.instructor}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      align: 'right' as const,
      render: (row: DemoLearnerLesson) => <StatusIndicator label={row.status} tone="success" />,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        meta="Developer 4 · Shared Learner / Parent Account"
        title={`Welcome, ${user?.full_name.split(' ')[0] ?? 'Learner'}`}
        description="One unified portal for learners and parents to view enrolled courses, upcoming lessons, learning progress, and payment summaries."
        actions={
          <Button
            size="sm"
            onClick={() => setPlaceholderAction('Request Lesson Slot')}
          >
            Request lesson
          </Button>
        }
      />

      <DemoDataNotice moduleLabel="Shared Learner / Parent Portal" />

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {LEARNER_DEMO_KPIS.map((kpi, idx) => (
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
          title="Learning Progress Overview"
          subtitle="Illustrative skill readiness breakdown (Demo data)"
          className="lg:col-span-2"
        >
          <div className="space-y-4">
            {LEARNER_DEMO_SKILLS.map((skill) => (
              <div key={skill.label} className="space-y-1.5">
                <div className="flex items-center justify-between text-sm">
                  <span className="font-medium text-[#2A1438]">{skill.label}</span>
                  <span className="font-mono text-xs text-[#6E3481] tabular-nums">
                    {skill.progress}%
                  </span>
                </div>
                <div className="h-2.5 w-full rounded-full bg-[#EFE7F5] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#6E3481] to-[#A569BD]"
                    style={{width: `${skill.progress}%`}}
                  />
                </div>
              </div>
            ))}
          </div>
        </SummaryCard>

        <SummaryCard title="Quick Actions" subtitle="Planned self-service links">
          <div className="divide-y divide-[#EFE7F5]">
            {['View course syllabus', 'Download payment receipts', 'Contact driving school'].map((label) => (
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
        title="Upcoming Lessons"
        subtitle="Sample preview schedule · Demonstration data"
      >
        <div className="-mx-5 -mb-5">
          <DataTable
            columns={columns}
            data={LEARNER_DEMO_LESSONS}
            rowKey={(row) => row.id}
          />
        </div>
      </SummaryCard>

      <SummaryCard title="Invoices & Receipts" subtitle="Payment history placeholder">
        <EmptyState
          title="No payment receipts connected yet"
          description="Official invoices, receipts, and payment balance updates will appear here once Developer 4 integrates the Learner/Parent billing view."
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
          This shared Learner/Parent feature is reserved for Developer 4 inside{' '}
          <code className="font-mono text-xs text-[#6E3481]">
            frontend/src/modules/learner_parent
          </code>{' '}
          and{' '}
          <code className="font-mono text-xs text-[#6E3481]">
            backend/app/modules/learner_parent
          </code>
          . Learner and Parent always share one account, one login, and one dashboard.
        </p>
      </Modal>
    </div>
  );
}
