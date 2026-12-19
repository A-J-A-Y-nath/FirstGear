import {getHomePathForRole} from '../../config/roles';
import {UserRole} from '../../types/auth';

export type PublicIntentKey =
  | 'car_training'
  | 'two_wheeler'
  | 'licence_assistance'
  | 'test_prep'
  | 'refresher'
  | 'enrollment'
  | 'trial_lesson'
  | 'instructor_training'
  | 'rto_application'
  | 'progress_tracking';

export interface IntentMeta {
  key: PublicIntentKey;
  label: string;
  category: 'program' | 'service';
}

export const INTENT_LABELS: Record<PublicIntentKey, IntentMeta> = {
  car_training: {key: 'car_training', label: 'Car Driving Training', category: 'program'},
  two_wheeler: {key: 'two_wheeler', label: 'Two-Wheeler Training', category: 'program'},
  licence_assistance: {
    key: 'licence_assistance',
    label: "Learner's Licence Assistance",
    category: 'program',
  },
  test_prep: {key: 'test_prep', label: 'Driving Test Preparation', category: 'program'},
  refresher: {key: 'refresher', label: 'Refresher Driving Courses', category: 'program'},
  enrollment: {key: 'enrollment', label: 'New Student Enrollment', category: 'service'},
  trial_lesson: {key: 'trial_lesson', label: 'Trial Driving Lessons', category: 'service'},
  instructor_training: {
    key: 'instructor_training',
    label: 'Instructor-Assisted Training',
    category: 'service',
  },
  rto_application: {
    key: 'rto_application',
    label: 'Licence Application Assistance',
    category: 'service',
  },
  progress_tracking: {
    key: 'progress_tracking',
    label: 'Training Progress Tracking',
    category: 'service',
  },
};

export function isValidIntentKey(value: string | null | undefined): value is PublicIntentKey {
  return Boolean(value && value in INTENT_LABELS);
}

/**
 * Resolves a preserved public program/service intent into the appropriate
 * protected application route for the authenticated user's role.
 */
export function resolveIntentDestination(intent: PublicIntentKey, role: UserRole): string {
  const qs = `?selected=${encodeURIComponent(intent)}`;

  switch (role) {
    case UserRole.LEARNER_PARENT:
      switch (intent) {
        case 'progress_tracking':
          return `/learner-parent/progress${qs}`;
        case 'trial_lesson':
        case 'instructor_training':
          return `/learner-parent/lessons${qs}`;
        default:
          return `/learner-parent/courses${qs}`;
      }

    case UserRole.OFFICE_STAFF:
      switch (intent) {
        case 'trial_lesson':
          return `/office-staff/enquiries${qs}`;
        case 'enrollment':
        case 'rto_application':
        case 'licence_assistance':
          return `/office-staff/registrations${qs}`;
        case 'instructor_training':
        case 'test_prep':
          return `/office-staff/bookings${qs}`;
        default:
          return `/office-staff/enquiries${qs}`;
      }

    case UserRole.INSTRUCTOR:
      switch (intent) {
        case 'trial_lesson':
        case 'instructor_training':
        case 'test_prep':
          return `/instructor/schedule${qs}`;
        case 'progress_tracking':
          return `/instructor/lessons${qs}`;
        default:
          return `/instructor/learners${qs}`;
      }

    case UserRole.ADMIN_OWNER:
      switch (intent) {
        case 'car_training':
        case 'two_wheeler':
        case 'refresher':
        case 'test_prep':
        case 'licence_assistance':
          return `/admin/courses${qs}`;
        case 'trial_lesson':
          return `/office-staff/enquiries${qs}`;
        case 'enrollment':
        case 'rto_application':
          return `/office-staff/registrations${qs}`;
        default:
          return `/admin/dashboard${qs}`;
      }

    default:
      return getHomePathForRole(role);
  }
}

/**
 * Validates that a redirect target is a safe internal application path.
 */
export function sanitizeInternalPath(path: string | null | undefined): string | null {
  if (!path || !path.startsWith('/') || path.startsWith('//')) return null;
  if (path === '/login' || path === '/signup') return null;
  return path;
}
