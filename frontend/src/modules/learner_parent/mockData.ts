export const LEARNER_DEMO_KPIS = [
  {label: 'Enrolled Courses', value: '1', detail: 'Automatic Beginner · Demo'},
  {label: 'Hours Completed', value: '6 / 10', detail: 'Illustrative progress · Demo'},
  {label: 'Upcoming Lessons', value: '2', detail: 'Next: Sat 10:00 AM · Demo'},
  {label: 'Balance Remaining', value: '$180', detail: 'Illustrative figure · Demo'},
];

export interface DemoLearnerLesson {
  id: string;
  date: string;
  time: string;
  instructor: string;
  topic: string;
  status: string;
}

export const LEARNER_DEMO_LESSONS: DemoLearnerLesson[] = [
  {
    id: 'll-1',
    date: 'Sat, Dec 26',
    time: '10:00 AM',
    instructor: 'David Carter',
    topic: 'Urban Intersections & Roundabouts',
    status: 'Confirmed',
  },
  {
    id: 'll-2',
    date: 'Tue, Dec 29',
    time: '04:00 PM',
    instructor: 'David Carter',
    topic: 'Highway Merging & Braking',
    status: 'Scheduled',
  },
];

export const LEARNER_DEMO_SKILLS = [
  {label: 'Vehicle Controls & Mirrors', progress: 90},
  {label: 'Residential & Junction Safety', progress: 75},
  {label: 'Parallel & Reverse Parking', progress: 50},
  {label: 'Highway & Night Driving', progress: 30},
];
