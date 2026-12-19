export const STAFF_DEMO_KPIS = [
  {label: 'Pending Registrations', value: '12', detail: 'Awaiting document check · Demo'},
  {label: 'Open Enquiries', value: '19', detail: '6 marked high priority · Demo'},
  {label: 'Bookings Today', value: '24', detail: 'All slots illustrative · Demo'},
  {label: 'Payments Recorded', value: '$3,180', detail: 'Today’s sample summary · Demo'},
];

export interface DemoEnquiryRow {
  id: string;
  contact: string;
  interest: string;
  received: string;
  status: string;
}

export const STAFF_DEMO_ENQUIRIES: DemoEnquiryRow[] = [
  {
    id: 'enq-1',
    contact: 'Priya Verma (Sample)',
    interest: 'Beginner Automatic · 10 hrs',
    received: 'Today, 09:40 AM',
    status: 'Needs Follow-up',
  },
  {
    id: 'enq-2',
    contact: 'Ethan Cole (Sample)',
    interest: 'Road Test Refresh · 4 hrs',
    received: 'Today, 08:15 AM',
    status: 'Scheduled',
  },
  {
    id: 'enq-3',
    contact: 'Sofia Ramirez (Sample)',
    interest: 'Teen Driver Course',
    received: 'Yesterday',
    status: 'Needs Follow-up',
  },
];

export const STAFF_DEMO_ACTIVITY = [
  {
    id: 'sa-1',
    title: 'Sample booking rescheduled',
    detail: 'Illustrative note for front-desk shift handover.',
    time: '45 mins ago · Demo',
  },
  {
    id: 'sa-2',
    title: 'Sample invoice receipt queued',
    detail: 'Illustrative placeholder for payment tracking workflow.',
    time: '3 hours ago · Demo',
  },
];
