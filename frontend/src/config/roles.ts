import {UserRole} from '../types/auth';

export interface RoleMetadata {
  role: UserRole;
  label: string;
  shortLabel: string;
  homePath: string;
  moduleOwner: string;
  description: string;
}

export const ROLE_METADATA: Record<UserRole, RoleMetadata> = {
  [UserRole.ADMIN_OWNER]: {
    role: UserRole.ADMIN_OWNER,
    label: 'Admin / Owner',
    shortLabel: 'Admin',
    homePath: '/admin/dashboard',
    moduleOwner: 'Developer 1',
    description: 'Full driving school oversight, user provisioning, and system governance.',
  },
  [UserRole.OFFICE_STAFF]: {
    role: UserRole.OFFICE_STAFF,
    label: 'Office Staff',
    shortLabel: 'Staff',
    homePath: '/office-staff/dashboard',
    moduleOwner: 'Developer 2',
    description: 'Registrations, enquiries, bookings, payment tracking, and front-desk operations.',
  },
  [UserRole.INSTRUCTOR]: {
    role: UserRole.INSTRUCTOR,
    label: 'Instructor',
    shortLabel: 'Instructor',
    homePath: '/instructor/dashboard',
    moduleOwner: 'Developer 3',
    description: 'Assigned learners, daily schedule, lesson logs, and availability management.',
  },
  [UserRole.LEARNER_PARENT]: {
    role: UserRole.LEARNER_PARENT,
    label: 'Learner / Parent',
    shortLabel: 'Learner / Parent',
    homePath: '/learner-parent/dashboard',
    moduleOwner: 'Developer 4',
    description: 'Single shared account for learners and parents tracking courses, lessons, and payments.',
  },
};

export const ALL_ROLES: UserRole[] = [
  UserRole.ADMIN_OWNER,
  UserRole.OFFICE_STAFF,
  UserRole.INSTRUCTOR,
  UserRole.LEARNER_PARENT,
];

export function getHomePathForRole(role: UserRole): string {
  return ROLE_METADATA[role]?.homePath ?? '/login';
}
