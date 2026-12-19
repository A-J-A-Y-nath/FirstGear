export type DayPatternPreset = 'weekdays' | 'weekends' | 'every_day' | 'custom';
export type OverrideType = 'unavailable' | 'available';
export type FleetVehicleCategory = 'car' | 'scooter' | 'two_wheeler' | 'simulator';
export type FuelType = 'petrol' | 'diesel' | 'cng' | 'electric' | 'hybrid' | 'none';
export type TransmissionType = 'manual' | 'automatic' | 'cvt' | 'none';
export type VehicleStatus =
  | 'available'
  | 'booked'
  | 'in_use'
  | 'under_maintenance'
  | 'breakdown'
  | 'inactive';
export type MaintenanceRecordType = 'scheduled_service' | 'repair' | 'inspection' | 'other';
export type MaintenanceStatus = 'scheduled' | 'in_progress' | 'completed' | 'cancelled';
export type BreakdownSeverity = 'low' | 'medium' | 'high' | 'critical';
export type BreakdownStatus = 'open' | 'reassignment_pending' | 'resolved';
export type InstructorEmploymentStatus = 'active' | 'on_leave' | 'probation' | 'inactive';
export type LeaveType = 'leave' | 'temporary_unavailable' | 'sick' | 'emergency';
export type LeaveStatus = 'pending' | 'approved' | 'rejected';
export type LessonType = 'car' | 'scooter' | 'theory' | 'simulator' | 'refresher';
export type LessonStatus =
  | 'confirmed'
  | 'pending_approval'
  | 'completed'
  | 'cancelled'
  | 'rescheduled'
  | 'no_show';

export const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;

export const TIME_RANGE_PRESETS = [
  {key: 'early_morning', label: 'Early morning', start: '06:00', end: '09:00'},
  {key: 'morning', label: 'Morning', start: '09:00', end: '12:00'},
  {key: 'afternoon', label: 'Afternoon', start: '12:00', end: '16:00'},
  {key: 'evening', label: 'Evening', start: '16:00', end: '20:00'},
] as const;

export interface TimeWindow {
  id?: string;
  day_of_week: number;
  start_time: string;
  end_time: string;
  preset_label?: string | null;
}

export interface LearnerPreferences {
  id?: string;
  learner_id?: string;
  day_pattern: DayPatternPreset;
  preferred_time_ranges: string[];
  preferred_lessons_per_week: number;
  preferred_start_date: string | null;
  preferred_instructor_id: string | null;
  woman_instructor_preferred: boolean;
  home_pickup_required: boolean;
  pickup_location: string | null;
  notes?: string | null;
}

export interface AvailabilityOverride {
  id: string;
  learner_id: string;
  override_date: string;
  override_type: OverrideType;
  start_time: string | null;
  end_time: string | null;
  reason: string | null;
}

export interface AvailabilityConflict {
  booking_id: string;
  booking_code: string;
  scheduled_date: string;
  start_time: string;
  end_time: string;
  lesson_type: LessonType;
  reason: string;
}

export interface LearnerAvailabilityBundle {
  learner_id: string;
  preferences: LearnerPreferences | null;
  weekly_rules: TimeWindow[];
  overrides: AvailabilityOverride[];
  conflicting_bookings: AvailabilityConflict[];
}

export interface InstructorShift {
  id?: string;
  day_of_week: number;
  start_time: string;
  end_time: string;
  shift_label?: string | null;
  is_active?: boolean;
}

export interface InstructorLeave {
  id: string;
  instructor_id: string;
  leave_type: LeaveType;
  start_date: string;
  end_date: string;
  start_time: string | null;
  end_time: string | null;
  reason: string | null;
  status: LeaveStatus;
}

export interface InstructorProfile {
  id: string;
  user_id: string | null;
  employee_code: string;
  full_name: string;
  email: string | null;
  phone: string;
  gender: string | null;
  is_woman: boolean;
  experience_years: number;
  qualifications: string[];
  licence_number: string | null;
  licence_expiry_date: string | null;
  qualified_categories: string[];
  employment_status: InstructorEmploymentStatus;
  weekly_holiday_days: number[];
  max_daily_lessons: number;
  supports_home_pickup: boolean;
  joined_date: string | null;
  bio: string | null;
  notes: string | null;
  is_active: boolean;
  shifts: InstructorShift[];
  leaves: InstructorLeave[];
}

export interface Vehicle {
  id: string;
  registration_number: string;
  category: FleetVehicleCategory;
  make: string | null;
  model: string;
  year: number | null;
  fuel_type: FuelType;
  transmission: TransmissionType;
  status: VehicleStatus;
  color: string | null;
  has_dual_control: boolean;
  odometer_km: number;
  registration_expiry_date: string | null;
  insurance_provider: string | null;
  insurance_policy_number: string | null;
  insurance_expiry_date: string | null;
  puc_certificate_number: string | null;
  puc_expiry_date: string | null;
  last_service_date: string | null;
  next_service_due_date: string | null;
  notes: string | null;
  is_active: boolean;
}

export interface VehicleReminder {
  vehicle_id: string;
  registration_number: string;
  model: string;
  reminder_type: string;
  expiry_date: string;
  days_remaining: number;
  is_overdue: boolean;
}

export interface MaintenanceRecord {
  id: string;
  vehicle_id: string;
  record_type: MaintenanceRecordType;
  title: string;
  description: string | null;
  service_date: string;
  next_service_due_date: string | null;
  cost_inr: string | number;
  vendor_name: string | null;
  status: MaintenanceStatus;
}

export interface FuelLog {
  id: string;
  vehicle_id: string;
  fuel_date: string;
  liters: string | number;
  cost_inr: string | number;
  odometer_km: number | null;
  fuel_station: string | null;
}

export interface BreakdownProposal {
  id: string;
  breakdown_report_id: string;
  booking_id: string;
  booking_code: string | null;
  scheduled_date: string | null;
  start_time: string | null;
  end_time: string | null;
  original_vehicle_id: string;
  proposed_vehicle_id: string | null;
  proposed_vehicle_label: string | null;
  status: 'pending' | 'approved' | 'rejected';
  notes: string | null;
}

export interface BreakdownReport {
  id: string;
  vehicle_id: string;
  vehicle_registration: string | null;
  reported_at: string;
  severity: BreakdownSeverity;
  description: string;
  location: string | null;
  status: BreakdownStatus;
  affected_bookings_count: number;
  proposals: BreakdownProposal[];
}

export interface LessonBooking {
  id: string;
  booking_code: string;
  learner_id: string;
  learner_name: string | null;
  instructor_id: string;
  instructor_name: string | null;
  vehicle_id: string | null;
  vehicle_label: string | null;
  lesson_type: LessonType;
  status: LessonStatus;
  scheduled_date: string;
  start_time: string;
  end_time: string;
  duration_minutes: number;
  pickup_required: boolean;
  pickup_location: string | null;
  notes: string | null;
  credit_transaction_ref: string | null;
  credit_policy_applied: string;
  cancellation_reason: string | null;
  cancellation_is_school_initiated: boolean;
  cancellation_hours_before: string | number | null;
}

export interface SchedulingSuggestion {
  scheduled_date: string;
  start_time: string;
  end_time: string;
  duration_minutes: number;
  lesson_type: LessonType;
  instructor_id: string;
  instructor_name: string;
  instructor_is_woman: boolean;
  vehicle_id: string | null;
  vehicle_label: string | null;
  score: number;
  score_reasons: string[];
  instructor_day_bookings: number;
}

export interface LearnerOption {
  id: string;
  learner_code: string;
  full_name: string;
}
