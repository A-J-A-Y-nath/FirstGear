import {
  CalendarCheck,
  Car,
  ClipboardCheck,
  FileText,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  UserCheck,
  Users,
  type LucideIcon,
} from 'lucide-react';
import heroDrivingImg from '../../assets/images/hero_driving.jpg';
import programCarImg from '../../assets/images/program_car.jpg';
import programLicenceImg from '../../assets/images/program_licence.jpg';
import programRefresherImg from '../../assets/images/program_refresher.jpg';
import programScooterImg from '../../assets/images/program_scooter.jpg';
import programTestImg from '../../assets/images/program_test.jpg';
import type {PublicIntentKey} from './routing';

export const HERO_IMAGE = heroDrivingImg;

export interface TrainingProgram {
  id: string;
  intent: PublicIntentKey;
  category: 'car' | 'two_wheeler' | 'licence';
  badge: string;
  title: string;
  description: string;
  priceLabel: string;
  priceMeta: string;
  duration: string;
  image: string;
  highlights: string[];
  ctaLabel: string;
}

export const TRAINING_PROGRAMS: TrainingProgram[] = [
  {
    id: 'car-driving',
    intent: 'car_training',
    category: 'car',
    badge: 'Most Popular',
    title: 'Car Driving Training',
    description:
      'Build real-road confidence in dual-control hatchbacks with structured city, slope, reverse-parking, and highway practice.',
    priceLabel: '₹7,500',
    priceMeta: 'full package',
    duration: '20 lessons · 45 min',
    image: programCarImg,
    highlights: [
      'Home pickup & flexible 6 AM–8 PM slots',
      'Theory classes & 4 simulator sessions',
      'Woman instructor preference supported',
    ],
    ctaLabel: 'Enroll in Car Training',
  },
  {
    id: 'two-wheeler',
    intent: 'two_wheeler',
    category: 'two_wheeler',
    badge: 'Beginner Friendly',
    title: 'Two-Wheeler Training',
    description:
      'Master scooter balance, braking, turning, and defensive city riding safely with patient one-on-one guidance.',
    priceLabel: '₹3,500',
    priceMeta: 'full package',
    duration: '10 lessons · 30 min',
    image: programScooterImg,
    highlights: [
      'Dedicated modern training scooters',
      'Road-signs & traffic safety class',
      'Ideal for college students & beginners',
    ],
    ctaLabel: 'Enroll in Two-Wheeler',
  },
  {
    id: 'learners-licence',
    intent: 'licence_assistance',
    category: 'licence',
    badge: 'RTO Guided',
    title: "Learner's Licence Assistance",
    description:
      'Stress-free document checks, application filing, online mock tests, and LL deadline tracking so nothing gets missed.',
    priceLabel: '₹10,500',
    priceMeta: 'Car + Licence pack',
    duration: 'End-to-end support',
    image: programLicenceImg,
    highlights: [
      'Single-capture KYC & document review',
      'Road-signs & traffic rules practice tests',
      '30-day wait & 6-month expiry tracking',
    ],
    ctaLabel: 'Explore Licence Assistance',
  },
  {
    id: 'test-preparation',
    intent: 'test_prep',
    category: 'licence',
    badge: 'Exam Ready',
    title: 'Driving Test Preparation',
    description:
      'Focused mock track runs covering 8-track control, hill starts, parallel parking, and RTO test-day vehicle support.',
    priceLabel: 'Included',
    priceMeta: 'in Car + Licence',
    duration: 'Track & test-day prep',
    image: programTestImg,
    highlights: [
      'Practice in the same car used on test day',
      'RTO slot booking & readiness check',
      'Structured feedback on weak maneuvers',
    ],
    ctaLabel: 'Explore Test Prep',
  },
  {
    id: 'refresher',
    intent: 'refresher',
    category: 'car',
    badge: 'For Licence Holders',
    title: 'Refresher Driving Courses',
    description:
      'One-hour practical sessions for licensed drivers getting back on busy Pune roads after a break or upgrading confidence.',
    priceLabel: '₹700',
    priceMeta: 'per lesson',
    duration: '60 min sessions',
    image: programRefresherImg,
    highlights: [
      'Peak-hour traffic & flyover confidence',
      'Parking, clutch & hill-start polishing',
      'Book only as many hours as you need',
    ],
    ctaLabel: 'Book Refresher Session',
  },
];

export interface ServiceItem {
  id: string;
  intent: PublicIntentKey;
  title: string;
  description: string;
  ctaLabel: string;
  icon: LucideIcon;
}

export const SERVICES: ServiceItem[] = [
  {
    id: 'new-enrollment',
    intent: 'enrollment',
    title: 'New Student Enrollment',
    description:
      'Simple digital registration with course selection, document upload, and unified learner/parent access from day one.',
    ctaLabel: 'Start enrollment →',
    icon: ClipboardCheck,
  },
  {
    id: 'trial-lesson',
    intent: 'trial_lesson',
    title: 'Trial Driving Lessons',
    description:
      'Nervous about committing? Take a guided trial lesson first and upgrade smoothly without re-entering your details.',
    ctaLabel: 'Book a trial lesson →',
    icon: Car,
  },
  {
    id: 'instructor-training',
    intent: 'instructor_training',
    title: 'Instructor-Assisted Training',
    description:
      'Learn safely with 10 certified instructors working morning and evening shifts — with woman-instructor requests honored.',
    ctaLabel: 'View training schedules →',
    icon: UserCheck,
  },
  {
    id: 'licence-assistance',
    intent: 'rto_application',
    title: 'Licence Application Assistance',
    description:
      'Guided paperwork, RTO test scheduling, and proactive reminders for waiting periods and learner licence expiries.',
    ctaLabel: 'Get licence support →',
    icon: FileText,
  },
  {
    id: 'progress-tracking',
    intent: 'progress_tracking',
    title: 'Training Progress Tracking',
    description:
      'Skill notes after every session so learners, parents, and covering instructors always know what to practise next.',
    ctaLabel: 'Track progress →',
    icon: TrendingUp,
  },
];

export const WHY_CHOOSE_US = [
  {
    icon: ShieldCheck,
    title: 'Dual-Control Safety',
    description:
      'Every car is fitted with an extra brake for the instructor, giving beginners calm peace of mind in traffic.',
  },
  {
    icon: CalendarCheck,
    title: 'Conflict-Free Scheduling',
    description:
      'Structured slots between 6 AM and 8 PM with automated reminders so no two learners share a car or instructor.',
  },
  {
    icon: Users,
    title: 'Shared Learner & Parent View',
    description:
      'One unified account lets both the learner and parent follow lessons, documents, and readiness together.',
  },
  {
    icon: Sparkles,
    title: 'Transparent Pricing',
    description:
      'Clear course fees kept separate from government RTO charges, with no hidden surprises.',
  },
];

export const SCHOOL_STATS = [
  {value: '120+', label: 'New learners every month'},
  {value: '12', label: 'Dual-control training cars'},
  {value: '6', label: 'Modern training scooters'},
  {value: '10', label: 'Certified instructors'},
];

export const TESTIMONIALS = [
  {
    quote:
      'I was terrified of city traffic, so I started with a trial lesson. My instructor was calm and patient, and the progress notes helped my parents follow every milestone.',
    name: 'Ananya Joshi',
    role: 'Car + Licence Learner, Kothrud',
  },
  {
    quote:
      'Enrolling my 18-year-old son was effortless. Everything — ID proof, course timing, and RTO dates — stayed organized in one shared account without chasing calls.',
    name: 'Rajesh Kulkarni',
    role: 'Parent of Two-Wheeler Learner, Baner',
  },
  {
    quote:
      'After five years away from driving, three Refresher lessons gave me my confidence back on Pune flyovers and tight basement parking spots.',
    name: 'Meera Patil',
    role: 'Refresher Course Graduate, Aundh',
  },
];

export const CONTACT_INFO = {
  address: 'FC Road, Shivajinagar, Pune, Maharashtra 411004',
  phone: '+91 20 4123 4567',
  email: 'hello@firstgeardriving.in',
  hours: 'Mon–Sun · 6:00 AM – 8:00 PM',
};
