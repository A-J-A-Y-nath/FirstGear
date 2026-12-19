-- FirstGear Driving School Management System
-- Normalized PostgreSQL Schema (Compatible with PostgreSQL 14+ on Windows 10/11)
-- Never silently drops existing tables or data.

CREATE TABLE IF NOT EXISTS users (
  id VARCHAR(64) PRIMARY KEY,
  email VARCHAR(255) NOT NULL UNIQUE,
  full_name VARCHAR(120) NOT NULL,
  phone VARCHAR(30) DEFAULT '',
  password_hash TEXT NOT NULL,
  role VARCHAR(20) NOT NULL CHECK (role IN ('OWNER', 'STAFF', 'INSTRUCTOR', 'LEARNER')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  hourly_rate NUMERIC(10, 2),
  qualifications TEXT,
  shift_start VARCHAR(5) DEFAULT '06:00',
  shift_end VARCHAR(5) DEFAULT '14:00',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS revoked_tokens (
  jti VARCHAR(64) PRIMARY KEY,
  expires_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS system_settings (
  id SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  school_name VARCHAR(140) NOT NULL,
  tagline VARCHAR(240) DEFAULT '',
  address TEXT DEFAULT '',
  phone VARCHAR(30) DEFAULT '',
  email VARCHAR(255) DEFAULT '',
  operating_start_hour SMALLINT NOT NULL DEFAULT 6,
  operating_end_hour SMALLINT NOT NULL DEFAULT 20,
  car_lesson_minutes SMALLINT NOT NULL DEFAULT 45,
  scooter_lesson_minutes SMALLINT NOT NULL DEFAULT 30,
  cancellation_window_hours NUMERIC(5,2) NOT NULL DEFAULT 3,
  reservation_hold_minutes INTEGER NOT NULL DEFAULT 120,
  min_ll_waiting_days INTEGER NOT NULL DEFAULT 30,
  ll_validity_months INTEGER NOT NULL DEFAULT 6,
  min_age_two_wheeler_gearless SMALLINT NOT NULL DEFAULT 16,
  min_age_two_wheeler_geared SMALLINT NOT NULL DEFAULT 18,
  min_age_car SMALLINT NOT NULL DEFAULT 18,
  gst_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  gst_rate_percent NUMERIC(5,2) NOT NULL DEFAULT 0,
  gst_number VARCHAR(40) DEFAULT '',
  invoice_prefix VARCHAR(12) NOT NULL DEFAULT 'FG',
  next_invoice_seq INTEGER NOT NULL DEFAULT 1001,
  expiry_warning_days INTEGER NOT NULL DEFAULT 30,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS courses (
  id VARCHAR(64) PRIMARY KEY,
  code VARCHAR(24) NOT NULL UNIQUE,
  name VARCHAR(120) NOT NULL,
  description TEXT NOT NULL,
  vehicle_category VARCHAR(20) NOT NULL CHECK (vehicle_category IN ('TWO_WHEELER', 'CAR', 'BOTH')),
  price NUMERIC(10, 2) NOT NULL CHECK (price >= 0),
  lesson_count INTEGER NOT NULL CHECK (lesson_count >= 1),
  lesson_duration_minutes INTEGER NOT NULL,
  theory_sessions INTEGER NOT NULL DEFAULT 0,
  simulator_sessions INTEGER NOT NULL DEFAULT 0,
  pickup_available BOOLEAN NOT NULL DEFAULT FALSE,
  includes_licence_assistance BOOLEAN NOT NULL DEFAULT FALSE,
  inclusions JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  is_per_lesson BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS learner_profiles (
  id VARCHAR(64) PRIMARY KEY,
  user_id VARCHAR(64) NOT NULL UNIQUE REFERENCES users(id) ON DELETE RESTRICT,
  dob DATE NOT NULL,
  address TEXT NOT NULL,
  emergency_contact_name VARCHAR(120) NOT NULL,
  emergency_contact_phone VARCHAR(30) NOT NULL,
  parent_guardian_name VARCHAR(120),
  parent_guardian_phone VARCHAR(30),
  parent_guardian_relation VARCHAR(60),
  ll_number VARCHAR(60),
  ll_issue_date DATE,
  ll_expiry_date DATE,
  registration_status VARCHAR(20) NOT NULL DEFAULT 'Pending' CHECK (registration_status IN ('Pending', 'Approved', 'Rejected')),
  rejection_reason TEXT,
  reviewed_by_user_id VARCHAR(64) REFERENCES users(id),
  reviewed_at TIMESTAMPTZ,
  eligibility_approved BOOLEAN NOT NULL DEFAULT FALSE,
  eligibility_notes TEXT,
  agreement_accepted_at TIMESTAMPTZ,
  agreement_version VARCHAR(20),
  preferred_vehicle VARCHAR(20) DEFAULT 'CAR',
  preferred_timing VARCHAR(80),
  pickup_location TEXT,
  assigned_staff_id VARCHAR(64) REFERENCES users(id),
  source_enquiry_id VARCHAR(64),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS enquiries (
  id VARCHAR(64) PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  phone VARCHAR(30) NOT NULL,
  email VARCHAR(255),
  dob DATE,
  preferred_vehicle VARCHAR(20) NOT NULL DEFAULT 'CAR',
  course_id VARCHAR(64) REFERENCES courses(id),
  ll_status VARCHAR(20) NOT NULL DEFAULT 'None',
  preferred_timing VARCHAR(80),
  pickup_location TEXT,
  source VARCHAR(30) NOT NULL,
  notes TEXT,
  assigned_staff_id VARCHAR(64) REFERENCES users(id),
  status VARCHAR(40) NOT NULL DEFAULT 'New',
  follow_up_date DATE,
  follow_up_remark TEXT,
  converted_learner_id VARCHAR(64) REFERENCES learner_profiles(id),
  history JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS enrollments (
  id VARCHAR(64) PRIMARY KEY,
  learner_id VARCHAR(64) NOT NULL REFERENCES learner_profiles(id) ON DELETE RESTRICT,
  course_id VARCHAR(64) NOT NULL REFERENCES courses(id) ON DELETE RESTRICT,
  enquiry_id VARCHAR(64) REFERENCES enquiries(id),
  status VARCHAR(20) NOT NULL CHECK (status IN ('Requested', 'Active', 'Completed', 'Cancelled')),
  included_lessons INTEGER NOT NULL,
  completed_lessons INTEGER NOT NULL DEFAULT 0,
  remaining_lessons INTEGER NOT NULL,
  extra_lessons INTEGER NOT NULL DEFAULT 0,
  missed_lessons INTEGER NOT NULL DEFAULT 0,
  cancelled_counted_lessons INTEGER NOT NULL DEFAULT 0,
  agreement_accepted_at TIMESTAMPTZ,
  start_date DATE,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS vehicles (
  id VARCHAR(64) PRIMARY KEY,
  registration_number VARCHAR(30) NOT NULL UNIQUE,
  category VARCHAR(20) NOT NULL CHECK (category IN ('TWO_WHEELER', 'CAR')),
  make VARCHAR(60) NOT NULL,
  model VARCHAR(80) NOT NULL,
  year SMALLINT NOT NULL,
  fuel_type VARCHAR(20) NOT NULL,
  insurance_expiry DATE NOT NULL,
  puc_expiry DATE NOT NULL,
  fitness_expiry DATE NOT NULL,
  odometer_km INTEGER NOT NULL DEFAULT 0,
  status VARCHAR(30) NOT NULL DEFAULT 'Available' CHECK (status IN ('Available', 'Under Review', 'Maintenance', 'Out of Service')),
  active_issue_id VARCHAR(64),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS vehicle_maintenance (
  id VARCHAR(64) PRIMARY KEY,
  vehicle_id VARCHAR(64) NOT NULL REFERENCES vehicles(id) ON DELETE RESTRICT,
  type VARCHAR(20) NOT NULL CHECK (type IN ('Fuel', 'Service', 'Maintenance', 'Repair', 'Breakdown')),
  title VARCHAR(140) NOT NULL,
  description TEXT DEFAULT '',
  cost NUMERIC(10, 2) NOT NULL DEFAULT 0,
  odometer_km INTEGER,
  log_date DATE NOT NULL,
  status VARCHAR(20) NOT NULL,
  reported_by_user_id VARCHAR(64) NOT NULL REFERENCES users(id),
  cleared_by_user_id VARCHAR(64) REFERENCES users(id),
  cleared_at TIMESTAMPTZ,
  resolution_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS vehicle_fines (
  id VARCHAR(64) PRIMARY KEY,
  vehicle_id VARCHAR(64) NOT NULL REFERENCES vehicles(id) ON DELETE RESTRICT,
  fine_reference VARCHAR(80) NOT NULL,
  fine_date DATE NOT NULL,
  reason TEXT NOT NULL,
  amount NUMERIC(10, 2) NOT NULL,
  assignment_ref VARCHAR(120),
  responsible_instructor_id VARCHAR(64) REFERENCES users(id),
  payment_status VARCHAR(20) NOT NULL DEFAULT 'Unpaid',
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS bookings (
  id VARCHAR(64) PRIMARY KEY,
  enrollment_id VARCHAR(64) NOT NULL REFERENCES enrollments(id) ON DELETE RESTRICT,
  learner_id VARCHAR(64) NOT NULL REFERENCES learner_profiles(id) ON DELETE RESTRICT,
  course_id VARCHAR(64) NOT NULL REFERENCES courses(id) ON DELETE RESTRICT,
  instructor_id VARCHAR(64) NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  vehicle_id VARCHAR(64) NOT NULL REFERENCES vehicles(id) ON DELETE RESTRICT,
  lesson_date DATE NOT NULL,
  start_time VARCHAR(5) NOT NULL,
  end_time VARCHAR(5) NOT NULL,
  duration_minutes INTEGER NOT NULL,
  pickup_requested BOOLEAN NOT NULL DEFAULT FALSE,
  pickup_location TEXT,
  status VARCHAR(30) NOT NULL,
  reservation_expires_at TIMESTAMPTZ,
  counted_against_allowance BOOLEAN NOT NULL DEFAULT FALSE,
  rejection_reason TEXT,
  cancellation_reason TEXT,
  approved_by_user_id VARCHAR(64) REFERENCES users(id),
  approved_at TIMESTAMPTZ,
  created_by_user_id VARCHAR(64) NOT NULL REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_bookings_date_inst ON bookings(lesson_date, instructor_id);
CREATE INDEX IF NOT EXISTS idx_bookings_date_veh ON bookings(lesson_date, vehicle_id);

CREATE TABLE IF NOT EXISTS lesson_records (
  id VARCHAR(64) PRIMARY KEY,
  booking_id VARCHAR(64) NOT NULL UNIQUE REFERENCES bookings(id) ON DELETE RESTRICT,
  enrollment_id VARCHAR(64) NOT NULL REFERENCES enrollments(id) ON DELETE RESTRICT,
  learner_id VARCHAR(64) NOT NULL REFERENCES learner_profiles(id) ON DELETE RESTRICT,
  instructor_id VARCHAR(64) NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  vehicle_id VARCHAR(64) NOT NULL REFERENCES vehicles(id) ON DELETE RESTRICT,
  lesson_date DATE NOT NULL,
  start_time VARCHAR(5) NOT NULL,
  end_time VARCHAR(5) NOT NULL,
  duration_minutes INTEGER NOT NULL,
  attendance VARCHAR(20) NOT NULL CHECK (attendance IN ('Present', 'Absent', 'Late')),
  skills_practised JSONB NOT NULL DEFAULT '[]'::jsonb,
  skill_ratings JSONB NOT NULL DEFAULT '{}'::jsonb,
  overall_performance VARCHAR(30) NOT NULL,
  problems TEXT,
  remarks TEXT,
  recommended_next_practice TEXT,
  is_published BOOLEAN NOT NULL DEFAULT TRUE,
  credit_deducted BOOLEAN NOT NULL DEFAULT TRUE,
  history JSONB NOT NULL DEFAULT '[]'::jsonb,
  recorded_by_user_id VARCHAR(64) NOT NULL REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS theory_sim_sessions (
  id VARCHAR(64) PRIMARY KEY,
  type VARCHAR(20) NOT NULL CHECK (type IN ('Theory', 'Road Sign', 'Simulator')),
  title VARCHAR(160) NOT NULL,
  course_category VARCHAR(20) NOT NULL,
  session_date DATE NOT NULL,
  start_time VARCHAR(5) NOT NULL,
  end_time VARCHAR(5) NOT NULL,
  trainer_id VARCHAR(64) NOT NULL REFERENCES users(id),
  learner_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  attendance JSONB NOT NULL DEFAULT '{}'::jsonb,
  remarks JSONB NOT NULL DEFAULT '{}'::jsonb,
  status VARCHAR(20) NOT NULL DEFAULT 'Scheduled',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS practice_questions (
  id VARCHAR(64) PRIMARY KEY,
  category VARCHAR(40) NOT NULL,
  prompt TEXT NOT NULL,
  options JSONB NOT NULL,
  correct_index SMALLINT NOT NULL,
  explanation TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS practice_attempts (
  id VARCHAR(64) PRIMARY KEY,
  learner_id VARCHAR(64) REFERENCES learner_profiles(id),
  user_id VARCHAR(64) NOT NULL REFERENCES users(id),
  started_at TIMESTAMPTZ NOT NULL,
  completed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  duration_seconds INTEGER NOT NULL,
  total_questions INTEGER NOT NULL,
  correct_count INTEGER NOT NULL,
  score_percent NUMERIC(5,2) NOT NULL,
  answers JSONB NOT NULL
);

CREATE TABLE IF NOT EXISTS rto_applications (
  id VARCHAR(64) PRIMARY KEY,
  learner_id VARCHAR(64) NOT NULL REFERENCES learner_profiles(id),
  enrollment_id VARCHAR(64) REFERENCES enrollments(id),
  vehicle_category VARCHAR(20) NOT NULL,
  application_status VARCHAR(30) NOT NULL,
  ll_applied_date DATE,
  ll_number VARCHAR(60),
  ll_issue_date DATE,
  ll_expiry_date DATE,
  test_date DATE,
  test_time VARCHAR(5),
  assigned_instructor_id VARCHAR(64) REFERENCES users(id),
  test_vehicle_id VARCHAR(64) REFERENCES vehicles(id),
  attempt_number INTEGER NOT NULL DEFAULT 1,
  result VARCHAR(20) NOT NULL DEFAULT 'Pending',
  result_remarks TEXT,
  licence_number VARCHAR(60),
  extra_lessons_recommended INTEGER NOT NULL DEFAULT 0,
  history JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS invoices (
  id VARCHAR(64) PRIMARY KEY,
  invoice_number VARCHAR(40) NOT NULL UNIQUE,
  learner_id VARCHAR(64) NOT NULL REFERENCES learner_profiles(id),
  enrollment_id VARCHAR(64) REFERENCES enrollments(id),
  issue_date DATE NOT NULL,
  due_date DATE NOT NULL,
  school_subtotal NUMERIC(10, 2) NOT NULL,
  government_fees_total NUMERIC(10, 2) NOT NULL DEFAULT 0,
  gst_rate NUMERIC(5, 2) NOT NULL DEFAULT 0,
  gst_amount NUMERIC(10, 2) NOT NULL DEFAULT 0,
  total_amount NUMERIC(10, 2) NOT NULL,
  paid_amount NUMERIC(10, 2) NOT NULL DEFAULT 0,
  refunded_amount NUMERIC(10, 2) NOT NULL DEFAULT 0,
  outstanding_balance NUMERIC(10, 2) NOT NULL,
  status VARCHAR(30) NOT NULL,
  created_by_user_id VARCHAR(64) NOT NULL REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS invoice_items (
  id VARCHAR(64) PRIMARY KEY,
  invoice_id VARCHAR(64) NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  description VARCHAR(200) NOT NULL,
  category VARCHAR(40) NOT NULL,
  amount NUMERIC(10, 2) NOT NULL,
  taxable BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS payments (
  id VARCHAR(64) PRIMARY KEY,
  invoice_id VARCHAR(64) NOT NULL REFERENCES invoices(id),
  learner_id VARCHAR(64) NOT NULL REFERENCES learner_profiles(id),
  amount NUMERIC(10, 2) NOT NULL CHECK (amount > 0),
  school_portion NUMERIC(10, 2) NOT NULL,
  government_portion NUMERIC(10, 2) NOT NULL DEFAULT 0,
  payment_method VARCHAR(30) NOT NULL,
  payment_date DATE NOT NULL,
  transaction_reference VARCHAR(120) NOT NULL UNIQUE,
  verification_status VARCHAR(30) NOT NULL,
  recorded_by_user_id VARCHAR(64) NOT NULL REFERENCES users(id),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS refunds (
  id VARCHAR(64) PRIMARY KEY,
  payment_id VARCHAR(64) NOT NULL REFERENCES payments(id),
  invoice_id VARCHAR(64) NOT NULL REFERENCES invoices(id),
  learner_id VARCHAR(64) NOT NULL REFERENCES learner_profiles(id),
  amount NUMERIC(10, 2) NOT NULL,
  reason TEXT NOT NULL,
  status VARCHAR(20) NOT NULL,
  requested_by_user_id VARCHAR(64) NOT NULL REFERENCES users(id),
  approved_by_user_id VARCHAR(64) REFERENCES users(id),
  approved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS instructor_payouts (
  id VARCHAR(64) PRIMARY KEY,
  instructor_id VARCHAR(64) NOT NULL REFERENCES users(id),
  period_start DATE NOT NULL,
  period_end DATE NOT NULL,
  completed_hours NUMERIC(8, 2) NOT NULL,
  hourly_rate NUMERIC(10, 2) NOT NULL,
  gross_amount NUMERIC(10, 2) NOT NULL,
  adjustment_amount NUMERIC(10, 2) NOT NULL DEFAULT 0,
  adjustment_note TEXT,
  net_amount NUMERIC(10, 2) NOT NULL,
  status VARCHAR(20) NOT NULL,
  payment_date DATE,
  reference VARCHAR(120),
  authorized_by_user_id VARCHAR(64) REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS documents (
  id VARCHAR(64) PRIMARY KEY,
  owner_type VARCHAR(20) NOT NULL,
  owner_id VARCHAR(64) NOT NULL,
  doc_type VARCHAR(80) NOT NULL,
  file_name VARCHAR(160) NOT NULL,
  stored_name VARCHAR(160) NOT NULL UNIQUE,
  mime_type VARCHAR(80) NOT NULL,
  size_bytes INTEGER NOT NULL,
  uploaded_by_user_id VARCHAR(64) NOT NULL REFERENCES users(id),
  verification_status VARCHAR(20) NOT NULL DEFAULT 'Pending',
  verification_note TEXT,
  expiry_date DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS notifications (
  id VARCHAR(64) PRIMARY KEY,
  user_id VARCHAR(64) NOT NULL REFERENCES users(id),
  title VARCHAR(180) NOT NULL,
  message TEXT NOT NULL,
  event_type VARCHAR(60) NOT NULL,
  channel VARCHAR(20) NOT NULL DEFAULT 'in_app',
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS support_tickets (
  id VARCHAR(64) PRIMARY KEY,
  ticket_number VARCHAR(40) NOT NULL UNIQUE,
  learner_id VARCHAR(64) REFERENCES learner_profiles(id),
  user_id VARCHAR(64) NOT NULL REFERENCES users(id),
  subject VARCHAR(160) NOT NULL,
  category VARCHAR(40) NOT NULL,
  description TEXT NOT NULL,
  assigned_staff_id VARCHAR(64) REFERENCES users(id),
  status VARCHAR(20) NOT NULL DEFAULT 'Open',
  resolution_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS compliance_records (
  id VARCHAR(64) PRIMARY KEY,
  category VARCHAR(40) NOT NULL,
  title VARCHAR(160) NOT NULL,
  reference_number VARCHAR(80),
  expiry_date DATE NOT NULL,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id VARCHAR(64) PRIMARY KEY,
  user_id VARCHAR(64) NOT NULL,
  user_name VARCHAR(120) NOT NULL,
  role VARCHAR(20) NOT NULL,
  action VARCHAR(80) NOT NULL,
  entity_type VARCHAR(40) NOT NULL,
  entity_id VARCHAR(64) NOT NULL,
  old_values JSONB,
  new_values JSONB,
  timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_audit_timestamp ON audit_logs(timestamp DESC);
