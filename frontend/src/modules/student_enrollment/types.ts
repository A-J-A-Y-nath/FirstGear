export type EnquirySource = 'call' | 'whatsapp' | 'walk_in' | 'other';
export type FollowUpChannel = 'call' | 'whatsapp' | 'walk_in' | 'email' | 'other';
export type EnquiryStatus =
  | 'new'
  | 'contacted'
  | 'trial_scheduled'
  | 'trial_completed'
  | 'converted'
  | 'lost';
export type VehicleCategory = 'two_wheeler' | 'car' | 'both';
export type TrialVehicleCategory = 'two_wheeler' | 'car';
export type LicenceStatus = 'none' | 'applied' | 'valid' | 'expired';
export type DrivingExperience = 'none' | 'beginner' | 'intermediate' | 'licensed';
export type TrialOutcome =
  | 'scheduled'
  | 'completed_interested'
  | 'completed_not_interested'
  | 'no_show'
  | 'rescheduled'
  | 'cancelled';
export type EnrollmentStatus = 'active' | 'completed' | 'on_hold' | 'cancelled';
export type InitialPaymentMethod = 'cash' | 'card' | 'upi' | 'bank_transfer' | 'pending';
export type FinanceSyncStatus = 'pending_integration' | 'synced' | 'manual';
export type DocumentStatus = 'pending' | 'uploaded' | 'verified' | 'rejected';

export interface StaffOption {
  id: string;
  full_name: string;
  email: string;
  role: string;
}

export interface Course {
  id: string;
  code: string;
  name: string;
  description: string | null;
  vehicle_category: VehicleCategory;
  price_inr: string | number;
  extra_lesson_price_inr: string | number | null;
  is_per_lesson: boolean;
  lesson_count: number;
  lesson_duration_minutes: number;
  included_services: string[];
  includes_home_pickup: boolean;
  includes_theory: boolean;
  simulator_sessions: number;
  includes_licence_assistance: boolean;
  includes_rto_test_booking: boolean;
  includes_test_day_vehicle: boolean;
  is_active: boolean;
  display_order: number;
  created_at: string;
  updated_at: string;
}

export interface CoursePayload {
  code?: string;
  name: string;
  description?: string | null;
  vehicle_category: VehicleCategory;
  price_inr: number;
  extra_lesson_price_inr?: number | null;
  is_per_lesson: boolean;
  lesson_count: number;
  lesson_duration_minutes: number;
  included_services: string[];
  includes_home_pickup: boolean;
  includes_theory: boolean;
  simulator_sessions: number;
  includes_licence_assistance: boolean;
  includes_rto_test_booking: boolean;
  includes_test_day_vehicle: boolean;
  display_order?: number;
  is_active?: boolean;
}

export interface DocumentTypeConfig {
  id: string;
  code: string;
  label: string;
  description: string | null;
  is_required: boolean;
  is_active: boolean;
  allowed_mime_types: string[];
  max_size_mb: number;
  display_order: number;
  created_at: string;
  updated_at: string;
}

export interface FollowUp {
  id: string;
  enquiry_id: string;
  staff_id: string | null;
  staff_name: string | null;
  channel: FollowUpChannel;
  summary: string;
  outcome: string | null;
  contacted_at: string;
  next_follow_up_at: string | null;
  is_completed: boolean;
  created_at: string;
  updated_at: string;
}

export interface TrialLesson {
  id: string;
  enquiry_id: string;
  scheduled_date: string;
  scheduled_time: string;
  vehicle_category: TrialVehicleCategory;
  instructor_id: string | null;
  instructor_name: string | null;
  pickup_required: boolean;
  pickup_location: string | null;
  outcome: TrialOutcome;
  feedback: string | null;
  created_at: string;
  updated_at: string;
}

export interface EnquirySummary {
  id: string;
  enquiry_code: string;
  full_name: string;
  phone: string;
  email: string | null;
  source: EnquirySource;
  interested_vehicle: VehicleCategory;
  interested_course_id: string | null;
  interested_course_name: string | null;
  learners_licence_status: LicenceStatus;
  pickup_required: boolean;
  pickup_location: string | null;
  notes: string | null;
  assigned_staff_id: string | null;
  assigned_staff_name: string | null;
  status: EnquiryStatus;
  enquiry_date: string;
  next_follow_up_at: string | null;
  is_follow_up_overdue: boolean;
  converted_learner_id: string | null;
  converted_at: string | null;
  lost_reason: string | null;
  follow_up_count: number;
  trial_count: number;
  created_at: string;
  updated_at: string;
}

export interface EnquiryDetail extends EnquirySummary {
  follow_ups: FollowUp[];
  trial_lessons: TrialLesson[];
}

export interface EnquiryStats {
  total: number;
  new_count: number;
  contacted_count: number;
  trial_scheduled_count: number;
  trial_completed_count: number;
  converted_count: number;
  lost_count: number;
  overdue_follow_ups: number;
}

export interface LearnerSummary {
  id: string;
  learner_code: string;
  user_id?: string | null;
  source_enquiry_id?: string | null;
  full_name: string;
  phone: string;
  email?: string | null;
  vehicle_preference: VehicleCategory;
  course_preference_id?: string | null;
  course_preference_name: string | null;
  driving_experience: DrivingExperience;
  learners_licence_status: LicenceStatus;
  assigned_instructor_id: string | null;
  assigned_instructor_name: string | null;
  woman_instructor_preferred: boolean;
  pickup_required: boolean;
  pickup_location: string | null;
  emergency_contact_name?: string | null;
  emergency_contact_phone?: string | null;
  is_active: boolean;
  enrollment_count: number;
  document_count?: number;
  created_at?: string;
  updated_at?: string;
}

export interface LearnerDetail extends LearnerSummary {
  date_of_birth: string | null;
  gender: string | null;
  address: string | null;
  city: string | null;
  emergency_contact_relation: string | null;
  learners_licence_number: string | null;
  learners_licence_issued_at: string | null;
  learners_licence_expires_at: string | null;
  preferred_start_date: string | null;
  preferred_instructor_id: string | null;
  preferred_instructor_name: string | null;
  notes: string | null;
}

export interface Enrollment {
  id: string;
  enrollment_code: string;
  learner_id: string;
  learner_code: string | null;
  learner_name: string | null;
  course_id: string;
  course_code: string | null;
  course_name: string | null;
  lesson_duration_minutes: number | null;
  source_enquiry_id: string | null;
  status: EnrollmentStatus;
  start_date: string | null;
  expected_end_date: string | null;
  completed_at: string | null;
  assigned_instructor_id: string | null;
  assigned_instructor_name: string | null;
  course_fee_snapshot_inr: string | number;
  govt_fee_estimate_inr: string | number;
  discount_inr: string | number;
  initial_payment_amount_inr: string | number;
  initial_payment_method: InitialPaymentMethod | null;
  initial_payment_reference: string | null;
  finance_invoice_ref: string | null;
  finance_sync_status: FinanceSyncStatus;
  allocated_lesson_credits: number;
  credit_allocation_ref: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface LearnerDocument {
  id: string;
  learner_id: string;
  learner_code: string | null;
  learner_name: string | null;
  document_type_id: string;
  document_type_code: string | null;
  document_type_label: string | null;
  status: DocumentStatus;
  original_filename: string;
  storage_backend: string;
  mime_type: string | null;
  file_size_bytes: number | null;
  checksum_sha256: string | null;
  document_number: string | null;
  expires_at: string | null;
  rejection_reason: string | null;
  uploaded_by_id: string | null;
  uploaded_at: string | null;
  verified_by_id: string | null;
  verified_at: string | null;
  created_at: string;
  updated_at: string;
}
