export interface DemoLessonRow {
  id: string;
  time: string;
  learner: string;
  instructor: string;
  sessionType: string;
  status: string;
}

export interface DemoActivityItem {
  id: string;
  title: string;
  detail: string;
  timestamp: string;
}

export const ADMIN_DEMO_KPIS = [
  {label: 'Active Learners', value: '184', detail: 'Illustrative total · Demo'},
  {label: 'Active Instructors', value: '14', detail: '11 scheduled today · Demo'},
  {label: 'Lessons This Week', value: '126', detail: 'Across 4 vehicles · Demo'},
  {label: 'Monthly Collections', value: '$28,450', detail: 'Illustrative figure · Demo'},
];

export const ADMIN_DEMO_WEEKLY_LESSONS = [
  {day: 'Mon', count: 22},
  {day: 'Tue', count: 26},
  {day: 'Wed', count: 19},
  {day: 'Thu', count: 28},
  {day: 'Fri', count: 24},
  {day: 'Sat', count: 17},
];

export const ADMIN_DEMO_UPCOMING_LESSONS: DemoLessonRow[] = [
  {
    id: 'demo-l1',
    time: '09:00 AM',
    learner: 'Maya Patel (Sample)',
    instructor: 'David Carter',
    sessionType: 'Highway Practice',
    status: 'Confirmed',
  },
  {
    id: 'demo-l2',
    time: '10:30 AM',
    learner: 'Lucas Bennett (Sample)',
    instructor: 'Priya Nair',
    sessionType: 'Parallel Parking',
    status: 'Confirmed',
  },
  {
    id: 'demo-l3',
    time: '01:00 PM',
    learner: 'Hannah Brooks (Sample)',
    instructor: 'Samuel Osei',
    sessionType: 'Mock Road Test',
    status: 'Pending Review',
  },
];

export const ADMIN_DEMO_ACTIVITY: DemoActivityItem[] = [
  {
    id: 'demo-a1',
    title: 'Sample enquiry logged',
    detail: 'Placeholder entry illustrating front-desk intake visibility.',
    timestamp: '2 hours ago · Demo',
  },
  {
    id: 'demo-a2',
    title: 'Sample course package renewed',
    detail: 'Placeholder entry representing a 10-hour automatic package.',
    timestamp: 'Yesterday · Demo',
  },
  {
    id: 'demo-a3',
    title: 'Sample instructor availability updated',
    detail: 'Placeholder entry showing schedule coordination events.',
    timestamp: '2 days ago · Demo',
  },
];
