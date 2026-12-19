export type Role = 'OWNER' | 'STAFF' | 'INSTRUCTOR' | 'LEARNER';

export type EnquiryStatus =
  | 'New'
  | 'Contacted'
  | 'Trial Scheduled'
  | 'Trial Completed'
  | 'Converted to Enrollment'
  | 'Lost / Not Interested';

export type RegistrationStatus = 'Pending' | 'Approved' | 'Rejected';

export type VehicleCategory = 'TWO_WHEELER' | 'CAR' | 'BOTH';

export type VehicleStatus = 'Available' | 'Under Review' | 'Maintenance' | 'Out of Service';

export type BookingStatus =
  | 'Pending'
  | 'Confirmed'
  | 'Rejected'
  | 'Completed'
  | 'Cancelled'
  | 'Reschedule Requested'
  | 'Missed';

export type PerformanceLevel = 'Needs Improvement' | 'Developing' | 'Good' | 'Excellent';

export type PaymentMethod = 'Cash' | 'UPI' | 'Card' | 'Bank Transfer' | 'Online Gateway';

export type TicketStatus = 'Open' | 'In Progress' | 'Resolved' | 'Closed';

export const SKILL_CATEGORIES = [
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

export type SkillCategory = (typeof SKILL_CATEGORIES)[number];

export interface User {
  id: string;
  email: string;
  fullName: string;
  phone: string;
  passwordHash: string;
  role: Role;
  isActive: boolean;
  hourlyRate?: number;
  qualifications?: string;
  specializations?: VehicleCategory[];
  shiftStart?: string;
  shiftEnd?: string;
  workingDays?: number[]; // 0=Sun..6=Sat
  isDemo?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface RevokedToken {
  jti: string;
  expiresAt: string;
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
  registrationStatus: RegistrationStatus;
  rejectionReason?: string;
  reviewedByUserId?: string;
  reviewedAt?: string;
  eligibilityApproved: boolean;
  eligibilityNotes?: string;
  agreementAcceptedAt?: string;
  agreementVersion?: string;
  preferredVehicle?: VehicleCategory;
  preferredTiming?: string;
  pickupLocation?: string;
  assignedStaffId?: string;
  sourceEnquiryId?: string;
  isDemo?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface DocumentRecord {
  id: string;
  ownerType: 'learner' | 'instructor' | 'vehicle' | 'school' | 'ticket' | 'rto';
  ownerId: string;
  docType: string;
  fileName: string;
  storedName: string;
  mimeType: string;
  sizeBytes: number;
  uploadedByUserId: string;
  verificationStatus: 'Pending' | 'Verified' | 'Rejected';
  verificationNote?: string;
  expiryDate?: string;
  createdAt: string;
}

export interface EnquiryHistoryEntry {
  at: string;
  byUserId: string;
  byName: string;
  note: string;
  statusFrom?: EnquiryStatus;
  statusTo?: EnquiryStatus;
}

export interface Enquiry {
  id: string;
  name: string;
  phone: string;
  email?: string;
  dob?: string;
  preferredVehicle: VehicleCategory;
  courseId?: string;
  llStatus: 'None' | 'Applied' | 'Active' | 'Expired';
  preferredTiming?: string;
  pickupLocation?: string;
  source: 'Website' | 'Phone' | 'Walk-in' | 'WhatsApp' | 'Referral' | 'Other';
  notes?: string;
  assignedStaffId?: string;
  status: EnquiryStatus;
  followUpDate?: string;
  followUpRemark?: string;
  convertedLearnerId?: string;
  convertedEnrollmentId?: string;
  history: EnquiryHistoryEntry[];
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
  createdAt: string;
  updatedAt: string;
}

export interface Enrollment {
  id: string;
  learnerId: string;
  courseId: string;
  enquiryId?: string;
  status: 'Requested' | 'Active' | 'Completed' | 'Cancelled';
  includedLessons: number;
  completedLessons: number;
  remainingLessons: number;
  extraLessons: number;
  missedLessons: number;
  cancelledCountedLessons: number;
  agreementAcceptedAt?: string;
  startDate?: string;
  completedAt?: string;
  isDemo?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Vehicle {
  id: string;
  registrationNumber: string;
  category: 'TWO_WHEELER' | 'CAR';
  make: string;
  model: string;
  year: number;
  fuelType: 'Petrol' | 'Diesel' | 'CNG' | 'Electric';
  insuranceExpiry: string;
  pucExpiry: string;
  fitnessExpiry: string;
  odometerKm: number;
  status: VehicleStatus;
  activeIssueId?: string;
  isDemo?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface VehicleMaintenance {
  id: string;
  vehicleId: string;
  type: 'Fuel' | 'Service' | 'Maintenance' | 'Repair' | 'Breakdown';
  title: string;
  description: string;
  cost: number;
  odometerKm?: number;
  date: string;
  status: 'Open' | 'Under Review' | 'Cleared' | 'Resolved';
  reportedByUserId: string;
  clearedByUserId?: string;
  clearedAt?: string;
  resolutionNote?: string;
  isDemo?: boolean;
  createdAt: string;
}

export interface VehicleFine {
  id: string;
  vehicleId: string;
  fineReference: string;
  date: string;
  reason: string;
  amount: number;
  assignmentRef?: string;
  responsibleInstructorId?: string;
  paymentStatus: 'Unpaid' | 'Paid' | 'Disputed';
  notes?: string;
  createdAt: string;
}

export interface InstructorLeave {
  id: string;
  instructorId: string;
  date: string;
  startTime: string;
  endTime: string;
  reason: string;
  status: 'Approved' | 'Cancelled';
  createdAt: string;
}

export interface Booking {
  id: string;
  enrollmentId: string;
  learnerId: string;
  courseId: string;
  instructorId: string;
  vehicleId: string;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:MM
  endTime: string; // HH:MM
  durationMinutes: number;
  pickupLocation?: string;
  pickupRequested: boolean;
  preferredInstructorId?: string;
  status: BookingStatus;
  reservationExpiresAt?: string;
  rejectionReason?: string;
  cancellationReason?: string;
  cancelledAt?: string;
  countedAgainstAllowance: boolean;
  rescheduleRequestedDate?: string;
  rescheduleRequestedTime?: string;
  reassignmentNote?: string;
  reminderSentAt?: string;
  createdByUserId: string;
  approvedByUserId?: string;
  approvedAt?: string;
  isDemo?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface LessonRecordCorrection {
  at: string;
  byUserId: string;
  byName: string;
  note: string;
  previousOverall: PerformanceLevel;
}

export interface LessonRecord {
  id: string;
  bookingId: string;
  enrollmentId: string;
  learnerId: string;
  instructorId: string;
  vehicleId: string;
  date: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  attendance: 'Present' | 'Absent' | 'Late';
  skillsPractised: string[];
  skillRatings: Record<string, PerformanceLevel>;
  overallPerformance: PerformanceLevel;
  problems?: string;
  remarks?: string;
  recommendedNextPractice?: string;
  isPublished: boolean;
  creditDeducted: boolean;
  history: LessonRecordCorrection[];
  recordedByUserId: string;
  isDemo?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface TheorySimSession {
  id: string;
  type: 'Theory' | 'Road Sign' | 'Simulator';
  title: string;
  courseCategory: VehicleCategory;
  date: string;
  startTime: string;
  endTime: string;
  trainerId: string;
  learnerIds: string[];
  attendance: Record<string, 'Present' | 'Absent'>;
  remarks: Record<string, string>;
  sessionNote?: string;
  status: 'Scheduled' | 'Completed' | 'Cancelled';
  isDemo?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PracticeQuestion {
  id: string;
  category: 'Road Signs' | 'Traffic Rules' | 'Safety';
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  signCode?: string;
  isActive: boolean;
  createdByUserId?: string;
  createdAt: string;
}

export interface PracticeAttempt {
  id: string;
  learnerId?: string;
  userId: string;
  startedAt: string;
  completedAt: string;
  durationSeconds: number;
  totalQuestions: number;
  correctCount: number;
  scorePercent: number;
  answers: Array<{
    questionId: string;
    selectedIndex: number;
    isCorrect: boolean;
  }>;
}

export interface RtoHistoryEntry {
  at: string;
  byUserId: string;
  byName: string;
  note: string;
}

export interface RtoApplication {
  id: string;
  learnerId: string;
  enrollmentId?: string;
  vehicleCategory: VehicleCategory;
  applicationStatus: 'Not Started' | 'LL Applied' | 'LL Issued' | 'Test Scheduled' | 'Passed' | 'Failed';
  llAppliedDate?: string;
  llNumber?: string;
  llIssueDate?: string;
  llExpiryDate?: string;
  testDate?: string;
  testTime?: string;
  assignedInstructorId?: string;
  testVehicleId?: string;
  attemptNumber: number;
  result: 'Pending' | 'Pass' | 'Fail';
  resultRemarks?: string;
  licenceNumber?: string;
  extraLessonsRecommended: number;
  history: RtoHistoryEntry[];
  isDemo?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface InvoiceLineItem {
  id: string;
  description: string;
  category: 'School Fee' | 'Extra Lesson' | 'Service Charge' | 'Government/RTO Fee' | 'Refresher';
  amount: number;
  taxable: boolean;
}

export interface Invoice {
  id: string;
  invoiceNumber: string;
  learnerId: string;
  enrollmentId?: string;
  issueDate: string;
  dueDate: string;
  lineItems: InvoiceLineItem[];
  schoolSubtotal: number;
  governmentFeesTotal: number;
  gstRate: number;
  gstAmount: number;
  totalAmount: number;
  paidAmount: number;
  refundedAmount: number;
  outstandingBalance: number;
  status: 'Unpaid' | 'Partially Paid' | 'Paid' | 'Refunded';
  notes?: string;
  createdByUserId: string;
  isDemo?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Payment {
  id: string;
  invoiceId: string;
  learnerId: string;
  amount: number;
  schoolPortion: number;
  governmentPortion: number;
  paymentMethod: PaymentMethod;
  paymentDate: string;
  transactionReference: string;
  verificationStatus: 'Verified' | 'Pending Verification';
  gatewayOrderId?: string;
  recordedByUserId: string;
  notes?: string;
  isDemo?: boolean;
  createdAt: string;
}

export interface Refund {
  id: string;
  paymentId: string;
  invoiceId: string;
  learnerId: string;
  amount: number;
  reason: string;
  status: 'Requested' | 'Approved' | 'Rejected';
  requestedByUserId: string;
  approvedByUserId?: string;
  approvedAt?: string;
  decisionNote?: string;
  createdAt: string;
}

export interface InstructorPayout {
  id: string;
  instructorId: string;
  periodStart: string;
  periodEnd: string;
  completedHours: number;
  hourlyRate: number;
  grossAmount: number;
  adjustmentAmount: number;
  adjustmentNote?: string;
  netAmount: number;
  status: 'Draft' | 'Authorized' | 'Paid';
  paymentDate?: string;
  reference?: string;
  authorizedByUserId?: string;
  createdAt: string;
}

export interface NotificationItem {
  id: string;
  userId: string;
  title: string;
  message: string;
  eventType: string;
  channel: 'in_app' | 'email_queued';
  isRead: boolean;
  relatedEntityType?: string;
  relatedEntityId?: string;
  createdAt: string;
}

export interface SupportTicket {
  id: string;
  ticketNumber: string;
  learnerId?: string;
  userId: string;
  subject: string;
  category: 'Scheduling' | 'Instructor' | 'Vehicle' | 'Billing' | 'RTO & Documents' | 'Other';
  description: string;
  assignedStaffId?: string;
  status: TicketStatus;
  resolutionNotes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ComplianceRecord {
  id: string;
  category:
    | 'School Document'
    | 'Vehicle Insurance'
    | 'PUC'
    | 'Fitness'
    | 'Instructor Qualification'
    | 'Learner Identity'
    | 'Address Proof'
    | 'LL'
    | 'RTO';
  title: string;
  referenceNumber?: string;
  relatedEntityType?: string;
  relatedEntityId?: string;
  expiryDate: string;
  notes?: string;
  createdAt: string;
}

export interface AuditLog {
  id: string;
  userId: string;
  userName: string;
  role: string;
  action: string;
  entityType: string;
  entityId: string;
  oldValues?: Record<string, unknown> | null;
  newValues?: Record<string, unknown> | null;
  timestamp: string;
}

export interface ImportHistory {
  id: string;
  entityType: 'learners' | 'instructors' | 'vehicles' | 'courses';
  fileName: string;
  totalRows: number;
  importedCount: number;
  skippedCount: number;
  errors: string[];
  importedByUserId: string;
  createdAt: string;
}

export interface SystemSettings {
  schoolName: string;
  tagline: string;
  address: string;
  phone: string;
  email: string;
  website: string;
  operatingStartHour: number; // 6
  operatingEndHour: number; // 20
  workingDays: number[]; // 1..6 (Mon-Sat)
  carLessonMinutes: number; // 45
  scooterLessonMinutes: number; // 30
  cancellationWindowHours: number; // 3
  reservationHoldMinutes: number; // 120
  minLlWaitingDays: number; // 30
  llValidityMonths: number; // 6
  minAgeTwoWheelerGearless: number; // 16
  minAgeTwoWheelerGeared: number; // 18
  minAgeCar: number; // 18
  gstEnabled: boolean;
  gstRatePercent: number; // 0 by default (Owner configurable, never hardcoded unsupported rate)
  gstNumber: string;
  invoicePrefix: string;
  nextInvoiceSeq: number;
  expiryWarningDays: number; // 30
  smtpConfigured: boolean;
  smtpHost: string;
  smtpFromEmail: string;
  onlineGatewayProvider: string;
  onlineGatewayEnabled: boolean;
  updatedAt: string;
}

export interface DatabaseState {
  meta: {
    version: number;
    ownerClaimed: boolean;
    demoSeeded: boolean;
    createdAt: string;
    updatedAt: string;
  };
  settings: SystemSettings;
  users: User[];
  revokedTokens: RevokedToken[];
  learnerProfiles: LearnerProfile[];
  documents: DocumentRecord[];
  enquiries: Enquiry[];
  courses: Course[];
  enrollments: Enrollment[];
  vehicles: Vehicle[];
  vehicleMaintenance: VehicleMaintenance[];
  vehicleFines: VehicleFine[];
  instructorLeaves: InstructorLeave[];
  bookings: Booking[];
  lessonRecords: LessonRecord[];
  theorySimSessions: TheorySimSession[];
  practiceQuestions: PracticeQuestion[];
  practiceAttempts: PracticeAttempt[];
  rtoApplications: RtoApplication[];
  invoices: Invoice[];
  payments: Payment[];
  refunds: Refund[];
  instructorPayouts: InstructorPayout[];
  notifications: NotificationItem[];
  supportTickets: SupportTicket[];
  complianceRecords: ComplianceRecord[];
  auditLogs: AuditLog[];
  importHistory: ImportHistory[];
}
