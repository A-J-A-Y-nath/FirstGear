export const INSTRUCTOR_DEMO_KPIS = [
  {label: 'Assigned Learners', value: '16', detail: 'Active cohort · Demo'},
  {label: 'Today’s Lessons', value: '5', detail: '7.5 total hours · Demo'},
  {label: 'Upcoming This Week', value: '22', detail: 'Illustrative schedule · Demo'},
  {label: 'Completed This Month', value: '64', detail: 'Demo summary figure'},
];

export interface DemoScheduleSlot {
  id: string;
  time: string;
  learner: string;
  focus: string;
  pickup: string;
  status: string;
}

export const INSTRUCTOR_DEMO_TODAY: DemoScheduleSlot[] = [
  {
    id: 'is-1',
    time: '08:30 AM',
    learner: 'Noah Jenkins (Sample)',
    focus: 'City Traffic & Lane Changes',
    pickup: 'Central Station',
    status: 'Scheduled',
  },
  {
    id: 'is-2',
    time: '10:30 AM',
    learner: 'Amina Hassan (Sample)',
    focus: 'Parallel & Reverse Parking',
    pickup: 'Northgate Library',
    status: 'Scheduled',
  },
  {
    id: 'is-3',
    time: '02:00 PM',
    learner: 'Daniel Kim (Sample)',
    focus: 'Mock Road Test Route B',
    pickup: 'FirstGear Office',
    status: 'Awaiting Confirmation',
  },
];
