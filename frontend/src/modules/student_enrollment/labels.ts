import type {StatusTone} from '../../components/ui';
import type {
  DocumentStatus,
  DrivingExperience,
  EnquirySource,
  EnquiryStatus,
  EnrollmentStatus,
  FollowUpChannel,
  InitialPaymentMethod,
  LicenceStatus,
  TrialOutcome,
  VehicleCategory,
} from './types';

export const ENQUIRY_SOURCE_OPTIONS = [
  {label: 'Call', value: 'call'},
  {label: 'WhatsApp', value: 'whatsapp'},
  {label: 'Walk-in', value: 'walk_in'},
  {label: 'Other', value: 'other'},
];

export const FOLLOW_UP_CHANNEL_OPTIONS = [
  {label: 'Call', value: 'call'},
  {label: 'WhatsApp', value: 'whatsapp'},
  {label: 'Walk-in', value: 'walk_in'},
  {label: 'Email', value: 'email'},
  {label: 'Other', value: 'other'},
];

export const ENQUIRY_STATUS_OPTIONS = [
  {label: 'New', value: 'new'},
  {label: 'Contacted', value: 'contacted'},
  {label: 'Trial Scheduled', value: 'trial_scheduled'},
  {label: 'Trial Completed', value: 'trial_completed'},
  {label: 'Converted', value: 'converted'},
  {label: 'Lost', value: 'lost'},
];

export const VEHICLE_CATEGORY_OPTIONS = [
  {label: 'Two-Wheeler', value: 'two_wheeler'},
  {label: 'Car', value: 'car'},
  {label: 'Both', value: 'both'},
];

export const TRIAL_VEHICLE_OPTIONS = [
  {label: 'Two-Wheeler', value: 'two_wheeler'},
  {label: 'Car', value: 'car'},
];

export const LICENCE_STATUS_OPTIONS = [
  {label: 'None', value: 'none'},
  {label: 'Applied', value: 'applied'},
  {label: 'Valid LL', value: 'valid'},
  {label: 'Expired LL', value: 'expired'},
];

export const DRIVING_EXPERIENCE_OPTIONS = [
  {label: 'None', value: 'none'},
  {label: 'Beginner', value: 'beginner'},
  {label: 'Intermediate', value: 'intermediate'},
  {label: 'Licensed', value: 'licensed'},
];

export const TRIAL_OUTCOME_OPTIONS = [
  {label: 'Scheduled', value: 'scheduled'},
  {label: 'Completed — Interested', value: 'completed_interested'},
  {label: 'Completed — Not Interested', value: 'completed_not_interested'},
  {label: 'No Show', value: 'no_show'},
  {label: 'Rescheduled', value: 'rescheduled'},
  {label: 'Cancelled', value: 'cancelled'},
];

export const ENROLLMENT_STATUS_OPTIONS = [
  {label: 'Active', value: 'active'},
  {label: 'Completed', value: 'completed'},
  {label: 'On Hold', value: 'on_hold'},
  {label: 'Cancelled', value: 'cancelled'},
];

export const PAYMENT_METHOD_OPTIONS = [
  {label: 'Pending', value: 'pending'},
  {label: 'Cash', value: 'cash'},
  {label: 'UPI', value: 'upi'},
  {label: 'Card', value: 'card'},
  {label: 'Bank Transfer', value: 'bank_transfer'},
];

export const DOCUMENT_STATUS_OPTIONS = [
  {label: 'Pending', value: 'pending'},
  {label: 'Uploaded', value: 'uploaded'},
  {label: 'Verified', value: 'verified'},
  {label: 'Rejected', value: 'rejected'},
];

export const ENQUIRY_STATUS_META: Record<EnquiryStatus, {label: string; tone: StatusTone}> = {
  new: {label: 'New', tone: 'info'},
  contacted: {label: 'Contacted', tone: 'neutral'},
  trial_scheduled: {label: 'Trial Scheduled', tone: 'warning'},
  trial_completed: {label: 'Trial Completed', tone: 'info'},
  converted: {label: 'Converted', tone: 'success'},
  lost: {label: 'Lost', tone: 'error'},
};

export const ENROLLMENT_STATUS_META: Record<EnrollmentStatus, {label: string; tone: StatusTone}> = {
  active: {label: 'Active', tone: 'success'},
  completed: {label: 'Completed', tone: 'info'},
  on_hold: {label: 'On Hold', tone: 'warning'},
  cancelled: {label: 'Cancelled', tone: 'error'},
};

export const DOCUMENT_STATUS_META: Record<DocumentStatus, {label: string; tone: StatusTone}> = {
  pending: {label: 'Pending', tone: 'neutral'},
  uploaded: {label: 'Uploaded', tone: 'warning'},
  verified: {label: 'Verified', tone: 'success'},
  rejected: {label: 'Rejected', tone: 'error'},
};

export const TRIAL_OUTCOME_META: Record<TrialOutcome, {label: string; tone: StatusTone}> = {
  scheduled: {label: 'Scheduled', tone: 'info'},
  completed_interested: {label: 'Interested', tone: 'success'},
  completed_not_interested: {label: 'Not Interested', tone: 'neutral'},
  no_show: {label: 'No Show', tone: 'warning'},
  rescheduled: {label: 'Rescheduled', tone: 'warning'},
  cancelled: {label: 'Cancelled', tone: 'error'},
};

export function formatLabel(value: string | null | undefined, map?: Record<string, string>): string {
  if (!value) return '—';
  if (map && map[value]) return map[value];
  return value.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

export const SOURCE_LABEL: Record<EnquirySource, string> = {
  call: 'Call',
  whatsapp: 'WhatsApp',
  walk_in: 'Walk-in',
  other: 'Other',
};

export const CHANNEL_LABEL: Record<FollowUpChannel, string> = {
  call: 'Call',
  whatsapp: 'WhatsApp',
  walk_in: 'Walk-in',
  email: 'Email',
  other: 'Other',
};

export const VEHICLE_LABEL: Record<VehicleCategory, string> = {
  two_wheeler: 'Two-Wheeler',
  car: 'Car',
  both: 'Both',
};

export const LICENCE_LABEL: Record<LicenceStatus, string> = {
  none: 'None',
  applied: 'Applied',
  valid: 'Valid LL',
  expired: 'Expired LL',
};

export const EXPERIENCE_LABEL: Record<DrivingExperience, string> = {
  none: 'None',
  beginner: 'Beginner',
  intermediate: 'Intermediate',
  licensed: 'Licensed',
};

export const PAYMENT_METHOD_LABEL: Record<InitialPaymentMethod, string> = {
  cash: 'Cash',
  card: 'Card',
  upi: 'UPI',
  bank_transfer: 'Bank Transfer',
  pending: 'Pending',
};

export function formatInr(amount: string | number | null | undefined): string {
  if (amount === null || amount === undefined || amount === '') return '—';
  const num = Number(amount);
  if (Number.isNaN(num)) return '—';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(num);
}

export function formatBytes(bytes: number | null | undefined): string {
  if (!bytes) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatDateOnly(value: string | null | undefined): string {
  if (!value) return '—';
  const dt = new Date(value.length === 10 ? `${value}T00:00:00` : value);
  if (Number.isNaN(dt.getTime())) return value;
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(dt);
}
