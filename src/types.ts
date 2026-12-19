export type Role = 'OWNER' | 'STAFF' | 'INSTRUCTOR' | 'LEARNER';
export type VehicleCategory = 'TWO_WHEELER' | 'CAR' | 'BOTH';

export interface SafeUser {
  id: string;
  email: string;
  fullName: string;
  phone: string;
  role: Role;
  isActive: boolean;
  hourlyRate?: number;
  qualifications?: string;
  specializations?: VehicleCategory[];
  shiftStart?: string;
  shiftEnd?: string;
  workingDays?: number[];
  isDemo?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Course {
  id: string;
  code: string;
  name: string;
  description: string;
  vehicleCategory: VehicleCategory;
  price: number;
  lessonCount: number;
  lessonDurationMinutes: number;
  theorySessions: number;
  simulatorSessions: number;
  pickupAvailable: boolean;
  includesLicenceAssistance: boolean;
  inclusions: string[];
  isActive: boolean;
  isPerLesson: boolean;
}

export interface PublicSchoolInfo {
  schoolName: string;
  tagline: string;
  address: string;
  phone: string;
  email: string;
  operatingStartHour: number;
  operatingEndHour: number;
  workingDays: number[];
  carLessonMinutes: number;
  scooterLessonMinutes: number;
  cancellationWindowHours: number;
  minLlWaitingDays: number;
  llValidityMonths: number;
}

export interface BootstrapData {
  setupRequired: boolean;
  demoSeeded: boolean;
  school: PublicSchoolInfo;
  courses: Course[];
}

export interface EligibilityInfo {
  age: number | null;
  eligible: boolean;
  warnings: string[];
}

export interface LearnerProfile {
  id: string;
  userId: string;
  dob: string;
  address: string;
  emergencyContactName: string;
  emergencyContactPhone: string;
  parentGuardianName?: string;
  parentGuardianPhone?: string;
  parentGuardianRelation?: string;
  llNumber?: string;
  llIssueDate?: string;
  llExpiryDate?: string;
  registrationStatus: 'Pending' | 'Approved' | 'Rejected';
  rejectionReason?: string;
  eligibilityApproved: boolean;
  eligibilityNotes?: string;
  agreementAcceptedAt?: string;
  agreementVersion?: string;
  preferredVehicle?: VehicleCategory;
  preferredTiming?: string;
  pickupLocation?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PendingIntent {
  type: 'course' | 'service';
  id: string;
  label: string;
}

export const COURSE_IMAGES: Record<string, string> = {
  'TW-BASIC': '/src/assets/images/firstgear_course_scooter_1797691831648.jpg',
  'CAR-LRN': '/src/assets/images/firstgear_course_car_1797691834149.jpg',
  'CAR-LIC': '/src/assets/images/firstgear_course_licence_1797691833953.jpg',
  'REF-1HR': '/src/assets/images/firstgear_hero_driving_1797691833826.jpg',
  'TRIAL-30': '/src/assets/images/firstgear_course_car_1797691834149.jpg',
  'EXTRA-45': '/src/assets/images/firstgear_simulator_room_1797691836405.jpg',
};

export const SKILL_LIST = [
  'Steering',
  'Clutch',
  'Gear Handling',
  'Reverse Parking',
  'Hill Start',
  'Road Awareness',
  'Traffic Handling',
  'Turning',
  'Braking',
  'Vehicle Control',
] as const;

export const PERFORMANCE_LEVELS = [
  'Needs Improvement',
  'Developing',
  'Good',
  'Excellent',
] as const;

export function formatINR(amount: number): string {
  return `₹${Number(amount || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

export function formatDate(dateStr?: string): string {
  if (!dateStr) return '—';
  const d = new Date(dateStr.length === 10 ? `${dateStr}T00:00:00` : dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function formatHour(hour: number): string {
  const h = hour % 12 || 12;
  const ampm = hour < 12 ? 'AM' : 'PM';
  return `${h}:00 ${ampm}`;
}
