import crypto from 'node:crypto';
import fs from 'node:fs';
import { Router } from 'express';
import { z } from 'zod';
import {
  addAuditLog,
  clearDemoData,
  getDb,
  loadDemoData,
  nextInvoiceNumber,
  pushNotification,
  UPLOAD_DIR,
  withTransaction,
} from '../store.ts';
import {
  confinePath,
  csvEscape,
  evaluateEligibility,
  hashPassword,
  parseCsv,
  sanitizeOriginalFilename,
  sanitizeUser,
  validateUploadedFile,
} from '../security.ts';
import {
  getLearnerProfileForUser,
  handleZodError,
  requireAuth,
  requireRole,
  type AuthedRequest,
} from '../middleware.ts';
import type {
  DatabaseState,
  Enrollment,
  Invoice,
  InvoiceLineItem,
  Role,
  User,
  VehicleCategory,
} from '../types.ts';

export const coreOpsRouter = Router();

// --- USERS / STAFF / INSTRUCTORS ---
coreOpsRouter.get('/users', requireAuth, requireRole('OWNER', 'STAFF', 'INSTRUCTOR'), (req: AuthedRequest, res) => {
  const db = getDb();
  const roleFilter = String(req.query.role || '').toUpperCase();
  let users = db.users;
  if (req.user!.role === 'INSTRUCTOR') {
    users = users.filter((u) => u.id === req.user!.id || u.role === 'LEARNER');
  } else if (req.user!.role === 'STAFF') {
    users = users.filter((u) => u.role === 'INSTRUCTOR' || u.role === 'STAFF' || u.role === 'LEARNER');
  }
  if (roleFilter) {
    users = users.filter((u) => u.role === roleFilter);
  }
  res.json(users.map((u) => sanitizeUser(u)));
});

const createUserSchema = z.object({
  fullName: z.string().min(2).max(120),
  email: z.string().email(),
  phone: z.string().min(7).max(20).optional().or(z.literal('')),
  password: z.string().min(8).max(128),
  role: z.enum(['OWNER', 'STAFF', 'INSTRUCTOR']),
  hourlyRate: z.number().min(0).optional(),
  qualifications: z.string().max(300).optional(),
  specializations: z.array(z.enum(['TWO_WHEELER', 'CAR', 'BOTH'])).optional(),
  shiftStart: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  shiftEnd: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  workingDays: z.array(z.number().min(0).max(6)).optional(),
});

// Only Owner creates Staff and Instructor accounts
coreOpsRouter.post('/users', requireAuth, requireRole('OWNER'), async (req: AuthedRequest, res) => {
  try {
    const data = createUserSchema.parse(req.body);
    const out = await withTransaction((db) => {
      const email = data.email.trim().toLowerCase();
      if (db.users.some((u) => u.email.toLowerCase() === email)) {
        return { error: 'Email is already registered.' as const };
      }
      const now = new Date().toISOString();
      const user = {
        id: `user-${crypto.randomUUID()}`,
        email,
        fullName: data.fullName.trim(),
        phone: data.phone?.trim() || '',
        passwordHash: hashPassword(data.password),
        role: data.role as Role,
        isActive: true,
        hourlyRate: data.role === 'INSTRUCTOR' ? data.hourlyRate ?? 300 : undefined,
        qualifications: data.qualifications?.trim(),
        specializations: data.specializations || (data.role === 'INSTRUCTOR' ? ['CAR'] : undefined),
        shiftStart: data.shiftStart || '06:00',
        shiftEnd: data.shiftEnd || '14:00',
        workingDays: data.workingDays || [1, 2, 3, 4, 5, 6],
        createdAt: now,
        updatedAt: now,
      };
      db.users.push(user);
      addAuditLog(db, req.user!, 'USER_CREATED', 'user', user.id, null, {
        email: user.email,
        role: user.role,
        hourlyRate: user.hourlyRate,
      });
      return { user: sanitizeUser(user) };
    });
    if ('error' in out) {
      res.status(409).json({ error: out.error });
      return;
    }
    res.status(201).json(out.user);
  } catch (err) {
    if (handleZodError(res, err)) return;
    res.status(500).json({ error: 'Unable to create user.' });
  }
});

const updateUserSchema = z.object({
  fullName: z.string().min(2).max(120).optional(),
  phone: z.string().max(20).optional(),
  isActive: z.boolean().optional(),
  hourlyRate: z.number().min(0).optional(),
  qualifications: z.string().max(300).optional(),
  specializations: z.array(z.enum(['TWO_WHEELER', 'CAR', 'BOTH'])).optional(),
  shiftStart: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  shiftEnd: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  workingDays: z.array(z.number().min(0).max(6)).optional(),
  newPassword: z.string().min(8).max(128).optional(),
});

coreOpsRouter.patch('/users/:id', requireAuth, requireRole('OWNER'), async (req: AuthedRequest, res) => {
  try {
    const data = updateUserSchema.parse(req.body);
    const out = await withTransaction((db) => {
      const user = db.users.find((u) => u.id === req.params.id);
      if (!user) return { notFound: true as const };
      const oldValues = {
        fullName: user.fullName,
        isActive: user.isActive,
        hourlyRate: user.hourlyRate,
        shiftStart: user.shiftStart,
        shiftEnd: user.shiftEnd,
      };
      if (data.fullName !== undefined) user.fullName = data.fullName.trim();
      if (data.phone !== undefined) user.phone = data.phone.trim();
      if (data.isActive !== undefined && user.id !== req.user!.id) user.isActive = data.isActive;
      if (data.hourlyRate !== undefined) user.hourlyRate = data.hourlyRate;
      if (data.qualifications !== undefined) user.qualifications = data.qualifications.trim();
      if (data.specializations !== undefined) user.specializations = data.specializations;
      if (data.shiftStart !== undefined) user.shiftStart = data.shiftStart;
      if (data.shiftEnd !== undefined) user.shiftEnd = data.shiftEnd;
      if (data.workingDays !== undefined) user.workingDays = data.workingDays;
      if (data.newPassword) user.passwordHash = hashPassword(data.newPassword);
      user.updatedAt = new Date().toISOString();
      addAuditLog(db, req.user!, 'USER_UPDATED', 'user', user.id, oldValues, {
        fullName: user.fullName,
        isActive: user.isActive,
        hourlyRate: user.hourlyRate,
        shiftStart: user.shiftStart,
        shiftEnd: user.shiftEnd,
      });
      return { user: sanitizeUser(user) };
    });
    if ('notFound' in out) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    res.json(out.user);
  } catch (err) {
    if (handleZodError(res, err)) return;
    res.status(500).json({ error: 'Unable to update user.' });
  }
});

// Public active list of instructors for booking preference dropdown (minimal fields)
coreOpsRouter.get('/instructors/directory', requireAuth, (_req, res) => {
  const db = getDb();
  const instructors = db.users
    .filter((u) => u.role === 'INSTRUCTOR' && u.isActive)
    .map((u) => ({
      id: u.id,
      fullName: u.fullName,
      phone: u.phone,
      qualifications: u.qualifications,
      specializations: u.specializations || ['CAR'],
      shiftStart: u.shiftStart || '06:00',
      shiftEnd: u.shiftEnd || '14:00',
      workingDays: u.workingDays || [1, 2, 3, 4, 5, 6],
    }));
  res.json(instructors);
});

// --- MODULE 3: COURSES ---
coreOpsRouter.get('/courses', (_req, res) => {
  const db = getDb();
  res.json(db.courses);
});

const courseSchema = z.object({
  code: z.string().min(2).max(24),
  name: z.string().min(2).max(120),
  description: z.string().min(5).max(800),
  vehicleCategory: z.enum(['TWO_WHEELER', 'CAR', 'BOTH']),
  price: z.number().min(0),
  lessonCount: z.number().int().min(1).max(200),
  lessonDurationMinutes: z.number().int().min(15).max(180),
  theorySessions: z.number().int().min(0).max(50).default(0),
  simulatorSessions: z.number().int().min(0).max(50).default(0),
  pickupAvailable: z.boolean().default(false),
  includesLicenceAssistance: z.boolean().default(false),
  inclusions: z.array(z.string().min(1)).default([]),
  isActive: z.boolean().default(true),
  isPerLesson: z.boolean().default(false),
});

coreOpsRouter.post('/courses', requireAuth, requireRole('OWNER'), async (req: AuthedRequest, res) => {
  try {
    const data = courseSchema.parse(req.body);
    const created = await withTransaction((db) => {
      const now = new Date().toISOString();
      const course = {
        id: `course-${crypto.randomUUID()}`,
        ...data,
        code: data.code.trim().toUpperCase(),
        name: data.name.trim(),
        createdAt: now,
        updatedAt: now,
      };
      db.courses.push(course);
      addAuditLog(db, req.user!, 'COURSE_CREATED', 'course', course.id, null, {
        name: course.name,
        price: course.price,
      });
      return course;
    });
    res.status(201).json(created);
  } catch (err) {
    if (handleZodError(res, err)) return;
    res.status(500).json({ error: 'Unable to create course.' });
  }
});

coreOpsRouter.patch('/courses/:id', requireAuth, requireRole('OWNER'), async (req: AuthedRequest, res) => {
  try {
    const data = courseSchema.partial().parse(req.body);
    const out = await withTransaction((db) => {
      const course = db.courses.find((c) => c.id === req.params.id);
      if (!course) return { notFound: true as const };
      const oldValues = { name: course.name, price: course.price, isActive: course.isActive };
      Object.assign(course, data);
      if (data.code) course.code = data.code.trim().toUpperCase();
      if (data.name) course.name = data.name.trim();
      course.updatedAt = new Date().toISOString();
      addAuditLog(db, req.user!, 'COURSE_UPDATED', 'course', course.id, oldValues, {
        name: course.name,
        price: course.price,
        isActive: course.isActive,
      });
      return { course };
    });
    if ('notFound' in out) {
      res.status(404).json({ error: 'Course not found.' });
      return;
    }
    res.json(out.course);
  } catch (err) {
    if (handleZodError(res, err)) return;
    res.status(500).json({ error: 'Unable to update course.' });
  }
});

// --- MODULE 1: ENQUIRIES & CRM ---
coreOpsRouter.get('/enquiries', requireAuth, requireRole('OWNER', 'STAFF'), (req, res) => {
  const db = getDb();
  const status = String(req.query.status || '');
  const q = String(req.query.q || '').trim().toLowerCase();
  const followUp = String(req.query.followUp || '');
  const today = new Date().toISOString().slice(0, 10);

  let items = db.enquiries;
  if (status) items = items.filter((e) => e.status === status);
  if (q) {
    items = items.filter(
      (e) =>
        e.name.toLowerCase().includes(q) ||
        e.phone.toLowerCase().includes(q) ||
        (e.email || '').toLowerCase().includes(q)
    );
  }
  if (followUp === 'overdue') {
    items = items.filter(
      (e) =>
        e.followUpDate &&
        e.followUpDate < today &&
        e.status !== 'Converted to Enrollment' &&
        e.status !== 'Lost / Not Interested'
    );
  } else if (followUp === 'pending') {
    items = items.filter(
      (e) =>
        e.followUpDate &&
        e.followUpDate >= today &&
        e.status !== 'Converted to Enrollment' &&
        e.status !== 'Lost / Not Interested'
    );
  }
  res.json(items);
});

const createEnquirySchema = z.object({
  name: z.string().min(2).max(120),
  phone: z.string().min(7).max(20),
  email: z.string().email().optional().or(z.literal('')),
  dob: z.string().optional().or(z.literal('')),
  preferredVehicle: z.enum(['TWO_WHEELER', 'CAR', 'BOTH']).default('CAR'),
  courseId: z.string().optional().or(z.literal('')),
  llStatus: z.enum(['None', 'Applied', 'Active', 'Expired']).default('None'),
  preferredTiming: z.string().max(80).optional().or(z.literal('')),
  pickupLocation: z.string().max(200).optional().or(z.literal('')),
  source: z.enum(['Website', 'Phone', 'Walk-in', 'WhatsApp', 'Referral', 'Other']).default('Walk-in'),
  notes: z.string().max(1000).optional().or(z.literal('')),
  assignedStaffId: z.string().optional().or(z.literal('')),
  followUpDate: z.string().optional().or(z.literal('')),
  followUpRemark: z.string().max(400).optional().or(z.literal('')),
});

coreOpsRouter.post('/enquiries', requireAuth, requireRole('OWNER', 'STAFF'), async (req: AuthedRequest, res) => {
  try {
    const data = createEnquirySchema.parse(req.body);
    const created = await withTransaction((db) => {
      const now = new Date().toISOString();
      const enquiry = {
        id: `enq-${crypto.randomUUID()}`,
        name: data.name.trim(),
        phone: data.phone.trim(),
        email: data.email?.trim() || undefined,
        dob: data.dob || undefined,
        preferredVehicle: data.preferredVehicle,
        courseId: data.courseId || undefined,
        llStatus: data.llStatus,
        preferredTiming: data.preferredTiming || undefined,
        pickupLocation: data.pickupLocation || undefined,
        source: data.source,
        notes: data.notes || undefined,
        assignedStaffId: data.assignedStaffId || req.user!.id,
        status: 'New' as const,
        followUpDate: data.followUpDate || undefined,
        followUpRemark: data.followUpRemark || undefined,
        history: [
          {
            at: now,
            byUserId: req.user!.id,
            byName: req.user!.fullName,
            note: `Enquiry captured via ${data.source}.`,
            statusTo: 'New' as const,
          },
        ],
        createdAt: now,
        updatedAt: now,
      };
      db.enquiries.unshift(enquiry);
      addAuditLog(db, req.user!, 'ENQUIRY_CREATED', 'enquiry', enquiry.id, null, {
        name: enquiry.name,
        source: enquiry.source,
      });
      return enquiry;
    });
    res.status(201).json(created);
  } catch (err) {
    if (handleZodError(res, err)) return;
    res.status(500).json({ error: 'Unable to create enquiry.' });
  }
});

const updateEnquirySchema = z.object({
  status: z
    .enum([
      'New',
      'Contacted',
      'Trial Scheduled',
      'Trial Completed',
      'Converted to Enrollment',
      'Lost / Not Interested',
    ])
    .optional(),
  assignedStaffId: z.string().optional(),
  followUpDate: z.string().optional().or(z.literal('')),
  followUpRemark: z.string().max(400).optional(),
  notes: z.string().max(1000).optional(),
  historyNote: z.string().max(400).optional(),
  courseId: z.string().optional(),
});

coreOpsRouter.patch('/enquiries/:id', requireAuth, requireRole('OWNER', 'STAFF'), async (req: AuthedRequest, res) => {
  try {
    const data = updateEnquirySchema.parse(req.body);
    const out = await withTransaction((db) => {
      const enquiry = db.enquiries.find((e) => e.id === req.params.id);
      if (!enquiry) return { notFound: true as const };
      const now = new Date().toISOString();
      const prevStatus = enquiry.status;
      if (data.status) enquiry.status = data.status;
      if (data.assignedStaffId !== undefined) enquiry.assignedStaffId = data.assignedStaffId || undefined;
      if (data.followUpDate !== undefined) enquiry.followUpDate = data.followUpDate || undefined;
      if (data.followUpRemark !== undefined) enquiry.followUpRemark = data.followUpRemark;
      if (data.notes !== undefined) enquiry.notes = data.notes;
      if (data.courseId !== undefined) enquiry.courseId = data.courseId || undefined;
      if (data.status || data.historyNote || data.followUpRemark) {
        enquiry.history.unshift({
          at: now,
          byUserId: req.user!.id,
          byName: req.user!.fullName,
          note:
            data.historyNote ||
            data.followUpRemark ||
            `Status updated from ${prevStatus} to ${enquiry.status}.`,
          statusFrom: prevStatus,
          statusTo: enquiry.status,
        });
      }
      enquiry.updatedAt = now;
      addAuditLog(db, req.user!, 'ENQUIRY_UPDATED', 'enquiry', enquiry.id, { status: prevStatus }, { status: enquiry.status, followUpDate: enquiry.followUpDate });
      return { enquiry };
    });
    if ('notFound' in out) {
      res.status(404).json({ error: 'Enquiry not found.' });
      return;
    }
    res.json(out.enquiry);
  } catch (err) {
    if (handleZodError(res, err)) return;
    res.status(500).json({ error: 'Unable to update enquiry.' });
  }
});

// Convert enquiry directly into learner account + profile + enrollment without re-entering data
const convertEnquirySchema = z.object({
  email: z.string().email(),
  tempPassword: z.string().min(8).max(128),
  dob: z.string().min(4),
  address: z.string().min(5).max(300),
  emergencyContactName: z.string().min(2).max(120),
  emergencyContactPhone: z.string().min(7).max(20),
  courseId: z.string().min(1),
});

coreOpsRouter.post('/enquiries/:id/convert', requireAuth, requireRole('OWNER', 'STAFF'), async (req: AuthedRequest, res) => {
  try {
    const data = convertEnquirySchema.parse(req.body);
    const out = await withTransaction((db) => {
      const enquiry = db.enquiries.find((e) => e.id === req.params.id);
      if (!enquiry) return { status: 404, error: 'Enquiry not found.' };
      if (enquiry.convertedLearnerId) {
        return { status: 409, error: 'This enquiry has already been converted.' };
      }
      const course = db.courses.find((c) => c.id === data.courseId);
      if (!course) return { status: 400, error: 'Selected course not found.' };
      const email = data.email.trim().toLowerCase();
      if (db.users.some((u) => u.email.toLowerCase() === email)) {
        return { status: 409, error: 'A user with this email already exists.' };
      }

      const now = new Date().toISOString();
      const userId = `user-${crypto.randomUUID()}`;
      const learnerId = `lrn-${crypto.randomUUID()}`;
      const enrollmentId = `enr-${crypto.randomUUID()}`;
      const eligibility = evaluateEligibility(data.dob, course.vehicleCategory, db.settings);

      db.users.push({
        id: userId,
        email,
        fullName: enquiry.name,
        phone: enquiry.phone,
        passwordHash: hashPassword(data.tempPassword),
        role: 'LEARNER',
        isActive: true,
        createdAt: now,
        updatedAt: now,
      });
      db.learnerProfiles.push({
        id: learnerId,
        userId,
        dob: data.dob,
        address: data.address.trim(),
        emergencyContactName: data.emergencyContactName.trim(),
        emergencyContactPhone: data.emergencyContactPhone.trim(),
        registrationStatus: 'Approved',
        reviewedByUserId: req.user!.id,
        reviewedAt: now,
        eligibilityApproved: eligibility.eligible,
        eligibilityNotes: eligibility.warnings.join(' ') || undefined,
        preferredVehicle: enquiry.preferredVehicle,
        preferredTiming: enquiry.preferredTiming,
        pickupLocation: enquiry.pickupLocation,
        assignedStaffId: enquiry.assignedStaffId || req.user!.id,
        sourceEnquiryId: enquiry.id,
        createdAt: now,
        updatedAt: now,
      });
      const enrollment = {
        id: enrollmentId,
        learnerId,
        courseId: course.id,
        enquiryId: enquiry.id,
        status: 'Active' as const,
        includedLessons: course.lessonCount,
        completedLessons: 0,
        remainingLessons: course.lessonCount,
        extraLessons: 0,
        missedLessons: 0,
        cancelledCountedLessons: 0,
        startDate: now.slice(0, 10),
        createdAt: now,
        updatedAt: now,
      };
      db.enrollments.push(enrollment);
      if (course.includesLicenceAssistance) {
        db.rtoApplications.push({
          id: `rto-${crypto.randomUUID()}`,
          learnerId,
          enrollmentId,
          vehicleCategory: course.vehicleCategory,
          applicationStatus: 'Not Started',
          attemptNumber: 1,
          result: 'Pending',
          extraLessonsRecommended: 0,
          history: [
            {
              at: now,
              byUserId: req.user!.id,
              byName: req.user!.fullName,
              note: 'RTO record initialized from converted enquiry.',
            },
          ],
          createdAt: now,
          updatedAt: now,
        });
      }

      enquiry.status = 'Converted to Enrollment';
      enquiry.convertedLearnerId = learnerId;
      enquiry.convertedEnrollmentId = enrollmentId;
      enquiry.updatedAt = now;
      enquiry.history.unshift({
        at: now,
        byUserId: req.user!.id,
        byName: req.user!.fullName,
        note: `Converted to learner account and enrolled in ${course.name}.`,
        statusTo: 'Converted to Enrollment',
      });
      pushNotification(
        db,
        userId,
        'Welcome to FirstGear',
        `Your account and enrollment in ${course.name} are active. Please sign in and accept your enrollment agreement.`,
        'enrollment_created',
        { relatedEntityType: 'enrollment', relatedEntityId: enrollmentId }
      );
      addAuditLog(db, req.user!, 'ENQUIRY_CONVERTED', 'enquiry', enquiry.id, null, {
        learnerId,
        enrollmentId,
        courseId: course.id,
      });
      return { status: 201, learnerId, enrollmentId, eligibility };
    });
    if ('error' in out) {
      res.status(out.status).json({ error: out.error });
      return;
    }
    res.status(201).json(out);
  } catch (err) {
    if (handleZodError(res, err)) return;
    res.status(500).json({ error: 'Unable to convert enquiry.' });
  }
});

// --- MODULE 2 & 19: LEARNERS, ADMISSIONS, ELIGIBILITY & ENROLLMENTS ---
coreOpsRouter.get('/learners', requireAuth, (req: AuthedRequest, res) => {
  const db = getDb();
  const q = String(req.query.q || '').trim().toLowerCase();
  const status = String(req.query.status || '');
  let profiles = db.learnerProfiles;

  if (req.user!.role === 'LEARNER') {
    profiles = profiles.filter((lp) => lp.userId === req.user!.id);
  } else if (req.user!.role === 'INSTRUCTOR') {
    const assignedIds = new Set(
      db.bookings.filter((b) => b.instructorId === req.user!.id).map((b) => b.learnerId)
    );
    profiles = profiles.filter((lp) => assignedIds.has(lp.id));
  }
  if (status) profiles = profiles.filter((lp) => lp.registrationStatus === status);

  const enriched = profiles
    .map((lp) => {
      const user = db.users.find((u) => u.id === lp.userId);
      const eligibility = evaluateEligibility(
        lp.dob,
        lp.preferredVehicle || 'CAR',
        db.settings
      );
      const enrollments = db.enrollments.filter((e) => e.learnerId === lp.id);
      const docs = db.documents.filter((d) => d.ownerType === 'learner' && d.ownerId === lp.id);
      return {
        ...lp,
        fullName: user?.fullName || 'Unknown',
        email: user?.email || '',
        phone: user?.phone || '',
        eligibility,
        enrollments,
        documentsCount: docs.length,
        verifiedDocsCount: docs.filter((d) => d.verificationStatus === 'Verified').length,
      };
    })
    .filter((item) => {
      if (!q) return true;
      return (
        item.fullName.toLowerCase().includes(q) ||
        item.email.toLowerCase().includes(q) ||
        item.phone.toLowerCase().includes(q) ||
        (item.llNumber || '').toLowerCase().includes(q)
      );
    });
  res.json(enriched);
});

coreOpsRouter.patch('/learners/:id/review', requireAuth, requireRole('OWNER', 'STAFF'), async (req: AuthedRequest, res) => {
  const schema = z.object({
    registrationStatus: z.enum(['Pending', 'Approved', 'Rejected']),
    rejectionReason: z.string().max(400).optional(),
    eligibilityApproved: z.boolean().optional(),
    eligibilityNotes: z.string().max(400).optional(),
    llNumber: z.string().max(60).optional(),
    llIssueDate: z.string().optional(),
    llExpiryDate: z.string().optional(),
  });
  try {
    const data = schema.parse(req.body);
    if (data.registrationStatus === 'Rejected' && !data.rejectionReason?.trim()) {
      res.status(400).json({ error: 'A rejection reason is required when rejecting a registration.' });
      return;
    }
    const out = await withTransaction((db) => {
      const lp = db.learnerProfiles.find((l) => l.id === req.params.id);
      if (!lp) return { notFound: true as const };
      const oldValues = {
        registrationStatus: lp.registrationStatus,
        eligibilityApproved: lp.eligibilityApproved,
        rejectionReason: lp.rejectionReason,
      };
      lp.registrationStatus = data.registrationStatus;
      lp.rejectionReason = data.registrationStatus === 'Rejected' ? data.rejectionReason?.trim() : undefined;
      if (data.eligibilityApproved !== undefined) lp.eligibilityApproved = data.eligibilityApproved;
      if (data.eligibilityNotes !== undefined) lp.eligibilityNotes = data.eligibilityNotes;
      if (data.llNumber !== undefined) lp.llNumber = data.llNumber.trim() || undefined;
      if (data.llIssueDate !== undefined) lp.llIssueDate = data.llIssueDate || undefined;
      if (data.llExpiryDate !== undefined) lp.llExpiryDate = data.llExpiryDate || undefined;
      lp.reviewedByUserId = req.user!.id;
      lp.reviewedAt = new Date().toISOString();
      lp.updatedAt = lp.reviewedAt;

      pushNotification(
        db,
        lp.userId,
        `Registration ${data.registrationStatus}`,
        data.registrationStatus === 'Rejected'
          ? `Your registration was rejected: ${lp.rejectionReason}`
          : data.registrationStatus === 'Approved'
            ? 'Your registration has been approved. You can now enroll in courses and request lessons.'
            : 'Your registration status was moved back to Pending.',
        `registration_${data.registrationStatus.toLowerCase()}`,
        { relatedEntityType: 'learner', relatedEntityId: lp.id, queueEmail: true }
      );
      addAuditLog(db, req.user!, 'LEARNER_REGISTRATION_REVIEWED', 'learner', lp.id, oldValues, {
        registrationStatus: lp.registrationStatus,
        eligibilityApproved: lp.eligibilityApproved,
        rejectionReason: lp.rejectionReason,
      });
      return { learner: lp };
    });
    if ('notFound' in out) {
      res.status(404).json({ error: 'Learner not found.' });
      return;
    }
    res.json(out.learner);
  } catch (err) {
    if (handleZodError(res, err)) return;
    res.status(500).json({ error: 'Unable to review learner registration.' });
  }
});

// Digital enrollment agreement acknowledgement
coreOpsRouter.post('/learners/:id/agreement', requireAuth, async (req: AuthedRequest, res) => {
  const out = await withTransaction((db) => {
    const lp = db.learnerProfiles.find((l) => l.id === req.params.id);
    if (!lp) return { status: 404, error: 'Learner not found.' };
    if (req.user!.role === 'LEARNER' && lp.userId !== req.user!.id) {
      return { status: 403, error: 'Access denied.' };
    }
    const now = new Date().toISOString();
    lp.agreementAcceptedAt = now;
    lp.agreementVersion = 'v1.0';
    lp.updatedAt = now;
    for (const enr of db.enrollments) {
      if (enr.learnerId === lp.id && !enr.agreementAcceptedAt) {
        enr.agreementAcceptedAt = now;
      }
    }
    addAuditLog(db, req.user!, 'ENROLLMENT_AGREEMENT_ACCEPTED', 'learner', lp.id, null, { version: 'v1.0' });
    return { status: 200, agreementAcceptedAt: now };
  });
  if ('error' in out) {
    res.status(out.status).json({ error: out.error });
    return;
  }
  res.json(out);
});

function findEnrollmentInvoice(db: DatabaseState, enrollmentId: string): Invoice | undefined {
  return db.invoices.find((inv) => inv.enrollmentId === enrollmentId);
}

function buildInvoiceSummary(inv?: Invoice) {
  return {
    invoiceId: inv?.id,
    invoiceNumber: inv?.invoiceNumber,
    invoiceStatus: inv?.status,
    invoiceTotal: inv?.totalAmount,
    invoicePaid: inv?.paidAmount,
    invoiceBalance: inv?.outstandingBalance,
  };
}

function ensureEnrollmentInvoice(
  db: DatabaseState,
  enr: Enrollment,
  actor: User,
  activatedNow: boolean
): { invoice: Invoice; created: boolean } | null {
  const existing = findEnrollmentInvoice(db, enr.id);
  if (existing) return { invoice: existing, created: false };

  const course = db.courses.find((c) => c.id === enr.courseId);
  if (!course || course.price <= 0) return null;

  const now = new Date();
  const issueDate = now.toISOString().slice(0, 10);
  const due = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  const dueDate = due.toISOString().slice(0, 10);

  const lineItems: InvoiceLineItem[] = [
    {
      id: `li-${crypto.randomUUID()}`,
      description: `${course.name} (${course.code})`,
      category: 'School Fee',
      amount: course.price,
      taxable: true,
    },
  ];

  const schoolSubtotal = course.price;
  const governmentFeesTotal = 0;
  const gstRate = db.settings.gstEnabled ? db.settings.gstRatePercent : 0;
  const gstAmount = Math.round(((schoolSubtotal * gstRate) / 100) * 100) / 100;
  const totalAmount = Math.round((schoolSubtotal + governmentFeesTotal + gstAmount) * 100) / 100;

  const inv: Invoice = {
    id: `inv-${crypto.randomUUID()}`,
    invoiceNumber: nextInvoiceNumber(db),
    learnerId: enr.learnerId,
    enrollmentId: enr.id,
    issueDate,
    dueDate,
    lineItems,
    schoolSubtotal,
    governmentFeesTotal,
    gstRate,
    gstAmount,
    totalAmount,
    paidAmount: 0,
    refundedAmount: 0,
    outstandingBalance: totalAmount,
    status: 'Unpaid',
    notes: 'Auto-generated upon enrollment activation. Government/RTO pass-through fees are billed separately.',
    createdByUserId: actor.id,
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
  };

  db.invoices.unshift(inv);

  const lp = db.learnerProfiles.find((l) => l.id === enr.learnerId);
  if (lp) {
    const title = activatedNow
      ? `Enrollment approved · Invoice ${inv.invoiceNumber}`
      : `Invoice ${inv.invoiceNumber} generated`;
    const body = activatedNow
      ? `Your enrollment for ${course.name} is active. Amount due: ₹${inv.totalAmount.toLocaleString('en-IN')} (School: ₹${schoolSubtotal.toLocaleString('en-IN')}, GST: ₹${gstAmount.toLocaleString('en-IN')}). Visit Invoices & Payments to submit payment.`
      : `Total ₹${inv.totalAmount.toLocaleString('en-IN')} (School: ₹${schoolSubtotal.toLocaleString('en-IN')}, Govt/RTO: ₹${governmentFeesTotal.toLocaleString('en-IN')}, GST: ₹${gstAmount.toLocaleString('en-IN')}).`;
    pushNotification(db, lp.userId, title, body, 'invoice_generated', {
      relatedEntityType: 'invoice',
      relatedEntityId: inv.id,
      queueEmail: true,
    });
  }

  addAuditLog(db, actor, 'INVOICE_CREATED', 'invoice', inv.id, null, {
    invoiceNumber: inv.invoiceNumber,
    enrollmentId: enr.id,
    schoolSubtotal,
    governmentFeesTotal,
    gstAmount,
    totalAmount,
    autoGenerated: true,
  });

  return { invoice: inv, created: true };
}

// Enrollments list & creation
coreOpsRouter.get('/enrollments', requireAuth, (req: AuthedRequest, res) => {
  const db = getDb();
  let items = db.enrollments;
  if (req.user!.role === 'LEARNER') {
    const lp = getLearnerProfileForUser(req.user!.id);
    items = lp ? items.filter((e) => e.learnerId === lp.id) : [];
  }
  const enriched = items.map((e) => {
    const lp = db.learnerProfiles.find((l) => l.id === e.learnerId);
    const u = lp ? db.users.find((x) => x.id === lp.userId) : undefined;
    const course = db.courses.find((c) => c.id === e.courseId);
    const inv = findEnrollmentInvoice(db, e.id);
    return {
      ...e,
      learnerName: u?.fullName || 'Unknown',
      courseName: course?.name || 'Course',
      coursePrice: course?.price || 0,
      vehicleCategory: course?.vehicleCategory || 'CAR',
      lessonDurationMinutes: course?.lessonDurationMinutes || 45,
      theorySessionsRequired: course?.theorySessions || 0,
      simulatorSessionsRequired: course?.simulatorSessions || 0,
      ...buildInvoiceSummary(inv),
    };
  });
  res.json(enriched);
});

coreOpsRouter.post('/enrollments', requireAuth, requireRole('OWNER', 'STAFF', 'LEARNER'), async (req: AuthedRequest, res) => {
  const schema = z.object({
    learnerId: z.string().optional(),
    courseId: z.string().min(1),
    extraLessons: z.number().int().min(0).max(50).optional(),
    acceptAgreement: z.boolean().optional(),
  });
  try {
    const data = schema.parse(req.body);
    const out = await withTransaction((db) => {
      const course = db.courses.find((c) => c.id === data.courseId && c.isActive);
      if (!course) return { status: 404, error: 'Active course not found.' };
      const learner =
        req.user!.role === 'LEARNER'
          ? db.learnerProfiles.find((l) => l.userId === req.user!.id)
          : db.learnerProfiles.find((l) => l.id === data.learnerId);
      if (!learner) return { status: 404, error: 'Learner profile not found.' };

      const eligibility = evaluateEligibility(learner.dob, course.vehicleCategory, db.settings);
      const now = new Date().toISOString();
      const status = req.user!.role === 'LEARNER' ? 'Requested' : 'Active';
      const enrollment = {
        id: `enr-${crypto.randomUUID()}`,
        learnerId: learner.id,
        courseId: course.id,
        status: status as 'Requested' | 'Active',
        includedLessons: course.lessonCount,
        completedLessons: 0,
        remainingLessons: course.lessonCount + (data.extraLessons || 0),
        extraLessons: data.extraLessons || 0,
        missedLessons: 0,
        cancelledCountedLessons: 0,
        agreementAcceptedAt: data.acceptAgreement ? now : learner.agreementAcceptedAt,
        startDate: status === 'Active' ? now.slice(0, 10) : undefined,
        createdAt: now,
        updatedAt: now,
      };
      if (data.acceptAgreement) {
        learner.agreementAcceptedAt = now;
        learner.agreementVersion = 'v1.0';
      }
      db.enrollments.unshift(enrollment);
      if (course.includesLicenceAssistance && !db.rtoApplications.some((r) => r.enrollmentId === enrollment.id)) {
        db.rtoApplications.push({
          id: `rto-${crypto.randomUUID()}`,
          learnerId: learner.id,
          enrollmentId: enrollment.id,
          vehicleCategory: course.vehicleCategory,
          applicationStatus: 'Not Started',
          attemptNumber: 1,
          result: 'Pending',
          extraLessonsRecommended: 0,
          history: [
            {
              at: now,
              byUserId: req.user!.id,
              byName: req.user!.fullName,
              note: 'RTO application initialized for licence package.',
            },
          ],
          createdAt: now,
          updatedAt: now,
        });
      }
      addAuditLog(db, req.user!, 'ENROLLMENT_CREATED', 'enrollment', enrollment.id, null, {
        learnerId: learner.id,
        courseId: course.id,
        status,
      });
      return { status: 201, enrollment, eligibility };
    });
    if ('error' in out) {
      res.status(out.status).json({ error: out.error });
      return;
    }
    res.status(201).json(out);
  } catch (err) {
    if (handleZodError(res, err)) return;
    res.status(500).json({ error: 'Unable to create enrollment.' });
  }
});

coreOpsRouter.patch('/enrollments/:id', requireAuth, requireRole('OWNER', 'STAFF'), async (req: AuthedRequest, res) => {
  const schema = z.object({
    status: z.enum(['Requested', 'Active', 'Completed', 'Cancelled']).optional(),
    addExtraLessons: z.number().int().min(1).max(30).optional(),
  });
  try {
    const data = schema.parse(req.body);
    const out = await withTransaction((db) => {
      const enr = db.enrollments.find((e) => e.id === req.params.id);
      if (!enr) return { notFound: true as const };
      const oldStatus = enr.status;
      let invoiceResult: { invoice: Invoice; created: boolean } | null = null;
      if (data.status) {
        enr.status = data.status;
        if (data.status === 'Active') {
          if (!enr.startDate) enr.startDate = new Date().toISOString().slice(0, 10);
          if (oldStatus !== 'Active') {
            invoiceResult = ensureEnrollmentInvoice(db, enr, req.user!, true);
            if (!invoiceResult?.created) {
              const lp = db.learnerProfiles.find((l) => l.id === enr.learnerId);
              if (lp) {
                pushNotification(
                  db,
                  lp.userId,
                  'Enrollment approved',
                  'Your course enrollment is now active. Check Invoices & Payments for fee details.',
                  'enrollment_activated',
                  { relatedEntityType: 'enrollment', relatedEntityId: enr.id, queueEmail: true }
                );
              }
            }
          }
        }
        if (data.status === 'Completed') {
          enr.completedAt = new Date().toISOString();
          const lp = db.learnerProfiles.find((l) => l.id === enr.learnerId);
          if (lp) {
            pushNotification(db, lp.userId, 'Course completed', 'Congratulations! Your enrollment has been marked completed.', 'course_completed', {
              relatedEntityType: 'enrollment',
              relatedEntityId: enr.id,
              queueEmail: true,
            });
          }
        }
      }
      if (data.addExtraLessons) {
        enr.extraLessons += data.addExtraLessons;
        enr.remainingLessons += data.addExtraLessons;
      }
      enr.updatedAt = new Date().toISOString();
      addAuditLog(db, req.user!, 'ENROLLMENT_UPDATED', 'enrollment', enr.id, { status: oldStatus }, {
        status: enr.status,
        extraLessons: enr.extraLessons,
        remainingLessons: enr.remainingLessons,
      });
      const linkedInvoice = invoiceResult?.invoice || findEnrollmentInvoice(db, enr.id);
      return {
        enrollment: enr,
        invoice: linkedInvoice,
        invoiceCreated: Boolean(invoiceResult?.created),
      };
    });
    if ('notFound' in out) {
      res.status(404).json({ error: 'Enrollment not found.' });
      return;
    }
    res.json({
      ...out.enrollment,
      ...buildInvoiceSummary(out.invoice),
      invoiceCreated: out.invoiceCreated,
    });
  } catch (err) {
    if (handleZodError(res, err)) return;
    res.status(500).json({ error: 'Unable to update enrollment.' });
  }
});

coreOpsRouter.post('/enrollments/:id/invoice', requireAuth, requireRole('OWNER', 'STAFF'), async (req: AuthedRequest, res) => {
  try {
    const out = await withTransaction((db) => {
      const enr = db.enrollments.find((e) => e.id === req.params.id);
      if (!enr) return { status: 404, error: 'Enrollment not found.' };
      if (enr.status !== 'Active' && enr.status !== 'Completed') {
        return { status: 400, error: 'Activate the enrollment before generating an invoice.' };
      }
      const result = ensureEnrollmentInvoice(db, enr, req.user!, false);
      if (!result) return { status: 400, error: 'Course pricing is missing for this enrollment.' };
      return { status: result.created ? 201 : 200, ...result };
    });
    if ('error' in out) {
      res.status(out.status).json({ error: out.error });
      return;
    }
    res.status(out.status).json({
      invoice: out.invoice,
      created: out.created,
      ...buildInvoiceSummary(out.invoice),
    });
  } catch {
    res.status(500).json({ error: 'Unable to generate invoice for enrollment.' });
  }
});

// --- SECURE DOCUMENTS (UPLOAD, VERIFY, DOWNLOAD) ---
coreOpsRouter.get('/documents', requireAuth, (req: AuthedRequest, res) => {
  const db = getDb();
  const ownerType = String(req.query.ownerType || '');
  const ownerId = String(req.query.ownerId || '');
  let docs = db.documents;
  if (req.user!.role === 'LEARNER') {
    const lp = getLearnerProfileForUser(req.user!.id);
    const ticketIds = new Set(db.supportTickets.filter((t) => t.userId === req.user!.id).map((t) => t.id));
    docs = docs.filter(
      (d) =>
        (lp && d.ownerType === 'learner' && d.ownerId === lp.id) ||
        (d.ownerType === 'ticket' && ticketIds.has(d.ownerId))
    );
  } else if (req.user!.role === 'INSTRUCTOR') {
    docs = docs.filter((d) => d.ownerType === 'instructor' && d.ownerId === req.user!.id);
  }
  if (ownerType) docs = docs.filter((d) => d.ownerType === ownerType);
  if (ownerId) docs = docs.filter((d) => d.ownerId === ownerId);
  res.json(docs);
});

const uploadDocSchema = z.object({
  ownerType: z.enum(['learner', 'instructor', 'vehicle', 'school', 'ticket', 'rto']),
  ownerId: z.string().min(1),
  docType: z.string().min(2).max(80),
  fileName: z.string().min(1).max(160),
  mimeType: z.enum(['application/pdf', 'image/jpeg', 'image/png']),
  base64Data: z.string().min(10),
  expiryDate: z.string().optional(),
});

coreOpsRouter.post('/documents', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const data = uploadDocSchema.parse(req.body);
    const db = getDb();
    if (req.user!.role === 'LEARNER') {
      const lp = getLearnerProfileForUser(req.user!.id);
      const isOwnLearner = lp && data.ownerType === 'learner' && data.ownerId === lp.id;
      const isOwnTicket =
        data.ownerType === 'ticket' &&
        db.supportTickets.some((t) => t.id === data.ownerId && t.userId === req.user!.id);
      if (!isOwnLearner && !isOwnTicket) {
        res.status(403).json({ error: 'Learners can only upload their own documents or ticket attachments.' });
        return;
      }
    } else if (req.user!.role === 'INSTRUCTOR') {
      if (!(data.ownerType === 'instructor' && data.ownerId === req.user!.id)) {
        res.status(403).json({ error: 'Instructors can only upload their own qualification documents.' });
        return;
      }
    }

    const buffer = Buffer.from(data.base64Data, 'base64');
    const valid = validateUploadedFile(data.mimeType, buffer);
    if (!valid.ok) {
      res.status(400).json({ error: valid.error });
      return;
    }
    const storedName = `${crypto.randomUUID()}${valid.ext}`;
    const targetPath = confinePath(UPLOAD_DIR, storedName);
    if (!targetPath) {
      res.status(400).json({ error: 'Invalid upload destination.' });
      return;
    }
    fs.writeFileSync(targetPath, buffer);

    const record = await withTransaction((d) => {
      const doc = {
        id: `doc-${crypto.randomUUID()}`,
        ownerType: data.ownerType,
        ownerId: data.ownerId,
        docType: data.docType.trim(),
        fileName: sanitizeOriginalFilename(data.fileName),
        storedName,
        mimeType: data.mimeType,
        sizeBytes: buffer.length,
        uploadedByUserId: req.user!.id,
        verificationStatus: 'Pending' as const,
        expiryDate: data.expiryDate || undefined,
        createdAt: new Date().toISOString(),
      };
      d.documents.unshift(doc);
      addAuditLog(d, req.user!, 'DOCUMENT_UPLOADED', 'document', doc.id, null, {
        ownerType: doc.ownerType,
        ownerId: doc.ownerId,
        docType: doc.docType,
      });
      return doc;
    });
    res.status(201).json(record);
  } catch (err) {
    if (handleZodError(res, err)) return;
    res.status(500).json({ error: 'Unable to upload document.' });
  }
});

coreOpsRouter.patch('/documents/:id/verify', requireAuth, requireRole('OWNER', 'STAFF'), async (req: AuthedRequest, res) => {
  const schema = z.object({
    verificationStatus: z.enum(['Pending', 'Verified', 'Rejected']),
    verificationNote: z.string().max(400).optional(),
  });
  try {
    const data = schema.parse(req.body);
    const out = await withTransaction((db) => {
      const doc = db.documents.find((d) => d.id === req.params.id);
      if (!doc) return { notFound: true as const };
      doc.verificationStatus = data.verificationStatus;
      doc.verificationNote = data.verificationNote;
      addAuditLog(db, req.user!, 'DOCUMENT_VERIFIED', 'document', doc.id, null, data);
      return { doc };
    });
    if ('notFound' in out) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }
    res.json(out.doc);
  } catch (err) {
    if (handleZodError(res, err)) return;
    res.status(500).json({ error: 'Unable to verify document.' });
  }
});

coreOpsRouter.get('/documents/:id/download', requireAuth, (req: AuthedRequest, res) => {
  const db = getDb();
  const doc = db.documents.find((d) => d.id === req.params.id);
  if (!doc) {
    res.status(404).json({ error: 'Document not found.' });
    return;
  }
  if (req.user!.role === 'LEARNER') {
    const lp = getLearnerProfileForUser(req.user!.id);
    const isOwn =
      (lp && doc.ownerType === 'learner' && doc.ownerId === lp.id) ||
      (doc.ownerType === 'ticket' &&
        db.supportTickets.some((t) => t.id === doc.ownerId && t.userId === req.user!.id));
    if (!isOwn) {
      res.status(403).json({ error: 'Access denied to this document.' });
      return;
    }
  } else if (req.user!.role === 'INSTRUCTOR' && !(doc.ownerType === 'instructor' && doc.ownerId === req.user!.id)) {
    res.status(403).json({ error: 'Access denied.' });
    return;
  }
  const safePath = confinePath(UPLOAD_DIR, doc.storedName);
  if (!safePath || !fs.existsSync(safePath)) {
    res.status(404).json({ error: 'Stored file missing.' });
    return;
  }
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Type', doc.mimeType);
  res.setHeader('Content-Disposition', `attachment; filename="${sanitizeOriginalFilename(doc.fileName)}"`);
  res.sendFile(safePath);
});

// --- MODULE 16: SYSTEM SETTINGS (OWNER ONLY) ---
coreOpsRouter.get('/settings', requireAuth, requireRole('OWNER', 'STAFF'), (req: AuthedRequest, res) => {
  const db = getDb();
  if (req.user!.role === 'STAFF') {
    res.json({
      schoolName: db.settings.schoolName,
      operatingStartHour: db.settings.operatingStartHour,
      operatingEndHour: db.settings.operatingEndHour,
      carLessonMinutes: db.settings.carLessonMinutes,
      scooterLessonMinutes: db.settings.scooterLessonMinutes,
      cancellationWindowHours: db.settings.cancellationWindowHours,
      minLlWaitingDays: db.settings.minLlWaitingDays,
      llValidityMonths: db.settings.llValidityMonths,
      gstEnabled: db.settings.gstEnabled,
      gstRatePercent: db.settings.gstRatePercent,
      expiryWarningDays: db.settings.expiryWarningDays,
    });
    return;
  }
  res.json(db.settings);
});

const settingsPatchSchema = z.object({
  schoolName: z.string().min(2).max(140).optional(),
  tagline: z.string().max(240).optional(),
  address: z.string().max(300).optional(),
  phone: z.string().max(30).optional(),
  email: z.string().email().optional(),
  website: z.string().max(160).optional(),
  operatingStartHour: z.number().int().min(0).max(23).optional(),
  operatingEndHour: z.number().int().min(1).max(24).optional(),
  workingDays: z.array(z.number().int().min(0).max(6)).optional(),
  carLessonMinutes: z.number().int().min(15).max(120).optional(),
  scooterLessonMinutes: z.number().int().min(15).max(120).optional(),
  cancellationWindowHours: z.number().min(0).max(48).optional(),
  reservationHoldMinutes: z.number().int().min(15).max(1440).optional(),
  minLlWaitingDays: z.number().int().min(0).max(180).optional(),
  llValidityMonths: z.number().int().min(1).max(24).optional(),
  minAgeTwoWheelerGearless: z.number().int().min(14).max(25).optional(),
  minAgeTwoWheelerGeared: z.number().int().min(16).max(25).optional(),
  minAgeCar: z.number().int().min(16).max(25).optional(),
  gstEnabled: z.boolean().optional(),
  gstRatePercent: z.number().min(0).max(28).optional(),
  gstNumber: z.string().max(40).optional(),
  invoicePrefix: z.string().min(1).max(10).optional(),
  expiryWarningDays: z.number().int().min(7).max(180).optional(),
  smtpHost: z.string().max(140).optional(),
  smtpFromEmail: z.string().max(140).optional(),
  smtpConfigured: z.boolean().optional(),
  onlineGatewayProvider: z.string().max(80).optional(),
  onlineGatewayEnabled: z.boolean().optional(),
});

coreOpsRouter.patch('/settings', requireAuth, requireRole('OWNER'), async (req: AuthedRequest, res) => {
  try {
    const data = settingsPatchSchema.parse(req.body);
    const updated = await withTransaction((db) => {
      const oldValues = { ...db.settings };
      Object.assign(db.settings, data, { updatedAt: new Date().toISOString() });
      addAuditLog(db, req.user!, 'SETTINGS_UPDATED', 'settings', 'system', oldValues, data);
      return db.settings;
    });
    res.json(updated);
  } catch (err) {
    if (handleZodError(res, err)) return;
    res.status(500).json({ error: 'Unable to update settings.' });
  }
});

// --- MODULE 18: AUDIT LOGS (OWNER ONLY FULL VIEW) ---
coreOpsRouter.get('/audit-logs', requireAuth, requireRole('OWNER'), (req, res) => {
  const db = getDb();
  const action = String(req.query.action || '').trim().toLowerCase();
  const role = String(req.query.role || '').toUpperCase();
  let logs = db.auditLogs;
  if (action) logs = logs.filter((l) => l.action.toLowerCase().includes(action) || l.entityType.toLowerCase().includes(action));
  if (role) logs = logs.filter((l) => l.role === role);
  res.json(logs.slice(0, 500));
});

// --- MODULE 17: DATA IMPORT & EXPORT (OWNER ONLY) ---
coreOpsRouter.get('/imports/history', requireAuth, requireRole('OWNER'), (_req, res) => {
  res.json(getDb().importHistory);
});

const importSchema = z.object({
  entityType: z.enum(['learners', 'instructors', 'vehicles', 'courses']),
  fileName: z.string().min(1).max(160),
  csvText: z.string().min(3),
});

coreOpsRouter.post('/imports', requireAuth, requireRole('OWNER'), async (req: AuthedRequest, res) => {
  try {
    const data = importSchema.parse(req.body);
    const rows = parseCsv(data.csvText);
    if (rows.length < 2) {
      res.status(400).json({ error: 'CSV must include a header row and at least one data row.' });
      return;
    }
    const headers = rows[0].map((h) => h.toLowerCase().trim());
    const dataRows = rows.slice(1);
    const idx = (name: string) => headers.indexOf(name.toLowerCase());

    const record = await withTransaction((db) => {
      const now = new Date().toISOString();
      let importedCount = 0;
      let skippedCount = 0;
      const errors: string[] = [];

      dataRows.forEach((row, i) => {
        const line = i + 2;
        if (data.entityType === 'vehicles') {
          const reg = row[idx('registrationnumber')] || row[0];
          const category = (row[idx('category')] || 'CAR').toUpperCase() === 'TWO_WHEELER' ? 'TWO_WHEELER' : 'CAR';
          const make = row[idx('make')] || '';
          const model = row[idx('model')] || '';
          if (!reg || !make || !model) {
            errors.push(`Row ${line}: registrationNumber, make, and model are required.`);
            skippedCount++;
            return;
          }
          if (db.vehicles.some((v) => v.registrationNumber.toLowerCase() === reg.toLowerCase())) {
            errors.push(`Row ${line}: duplicate vehicle ${reg}.`);
            skippedCount++;
            return;
          }
          db.vehicles.push({
            id: `veh-${crypto.randomUUID()}`,
            registrationNumber: reg.toUpperCase(),
            category,
            make,
            model,
            year: Number(row[idx('year')] || new Date().getFullYear()),
            fuelType: (row[idx('fueltype')] as 'Petrol' | 'Diesel' | 'CNG' | 'Electric') || 'Petrol',
            insuranceExpiry: row[idx('insuranceexpiry')] || '2027-12-31',
            pucExpiry: row[idx('pucexpiry')] || '2027-06-30',
            fitnessExpiry: row[idx('fitnessexpiry')] || '2028-12-31',
            odometerKm: Number(row[idx('odometerkm')] || 0),
            status: 'Available',
            createdAt: now,
            updatedAt: now,
          });
          importedCount++;
        } else if (data.entityType === 'courses') {
          const code = row[idx('code')] || '';
          const name = row[idx('name')] || '';
          const price = Number(row[idx('price')]);
          if (!code || !name || Number.isNaN(price)) {
            errors.push(`Row ${line}: code, name, and numeric price are required.`);
            skippedCount++;
            return;
          }
          if (db.courses.some((c) => c.code.toLowerCase() === code.toLowerCase())) {
            errors.push(`Row ${line}: duplicate course code ${code}.`);
            skippedCount++;
            return;
          }
          db.courses.push({
            id: `course-${crypto.randomUUID()}`,
            code: code.toUpperCase(),
            name,
            description: row[idx('description')] || `${name} training package`,
            vehicleCategory: (row[idx('vehiclecategory')] as VehicleCategory) || 'CAR',
            price,
            lessonCount: Number(row[idx('lessoncount')] || 10),
            lessonDurationMinutes: Number(row[idx('lessondurationminutes')] || 45),
            theorySessions: Number(row[idx('theorysessions')] || 0),
            simulatorSessions: Number(row[idx('simulatorsessions')] || 0),
            pickupAvailable: (row[idx('pickupavailable')] || '').toLowerCase() === 'true',
            includesLicenceAssistance: (row[idx('includeslicenceassistance')] || '').toLowerCase() === 'true',
            inclusions: (row[idx('inclusions')] || '').split('|').filter(Boolean),
            isActive: true,
            isPerLesson: false,
            createdAt: now,
            updatedAt: now,
          });
          importedCount++;
        } else if (data.entityType === 'instructors') {
          const fullName = row[idx('fullname')] || row[idx('name')] || '';
          const email = (row[idx('email')] || '').toLowerCase();
          if (!fullName || !email.includes('@')) {
            errors.push(`Row ${line}: fullName and valid email are required.`);
            skippedCount++;
            return;
          }
          if (db.users.some((u) => u.email.toLowerCase() === email)) {
            errors.push(`Row ${line}: duplicate email ${email}.`);
            skippedCount++;
            return;
          }
          db.users.push({
            id: `user-${crypto.randomUUID()}`,
            fullName,
            email,
            phone: row[idx('phone')] || '',
            passwordHash: hashPassword(crypto.randomBytes(16).toString('hex')),
            role: 'INSTRUCTOR',
            isActive: true,
            hourlyRate: Number(row[idx('hourlyrate')] || 300),
            qualifications: row[idx('qualifications')] || '',
            specializations: ['CAR'],
            shiftStart: row[idx('shiftstart')] || '06:00',
            shiftEnd: row[idx('shiftend')] || '14:00',
            workingDays: [1, 2, 3, 4, 5, 6],
            createdAt: now,
            updatedAt: now,
          });
          importedCount++;
        } else {
          // learners
          const fullName = row[idx('fullname')] || row[idx('name')] || '';
          const email = (row[idx('email')] || '').toLowerCase();
          const phone = row[idx('phone')] || '';
          if (!fullName || !email.includes('@') || !phone) {
            errors.push(`Row ${line}: fullName, email, and phone are required.`);
            skippedCount++;
            return;
          }
          if (db.users.some((u) => u.email.toLowerCase() === email)) {
            errors.push(`Row ${line}: duplicate email ${email}.`);
            skippedCount++;
            return;
          }
          const userId = `user-${crypto.randomUUID()}`;
          db.users.push({
            id: userId,
            fullName,
            email,
            phone,
            passwordHash: hashPassword(crypto.randomBytes(16).toString('hex')),
            role: 'LEARNER',
            isActive: true,
            createdAt: now,
            updatedAt: now,
          });
          db.learnerProfiles.push({
            id: `lrn-${crypto.randomUUID()}`,
            userId,
            dob: row[idx('dob')] || '2000-01-01',
            address: row[idx('address')] || 'Imported address pending verification',
            emergencyContactName: row[idx('emergencycontactname')] || 'Pending',
            emergencyContactPhone: row[idx('emergencycontactphone')] || phone,
            registrationStatus: 'Pending',
            eligibilityApproved: false,
            preferredVehicle: (row[idx('preferredvehicle')] as VehicleCategory) || 'CAR',
            createdAt: now,
            updatedAt: now,
          });
          importedCount++;
        }
      });

      const hist = {
        id: `imp-${crypto.randomUUID()}`,
        entityType: data.entityType,
        fileName: sanitizeOriginalFilename(data.fileName),
        totalRows: dataRows.length,
        importedCount,
        skippedCount,
        errors,
        importedByUserId: req.user!.id,
        createdAt: now,
      };
      db.importHistory.unshift(hist);
      addAuditLog(db, req.user!, 'CSV_IMPORT_EXECUTED', data.entityType, hist.id, null, {
        importedCount,
        skippedCount,
      });
      return hist;
    });
    res.status(201).json(record);
  } catch (err) {
    if (handleZodError(res, err)) return;
    res.status(500).json({ error: 'Unable to execute import.' });
  }
});

coreOpsRouter.get('/exports/:entity', requireAuth, requireRole('OWNER'), (req, res) => {
  const db = getDb();
  const entity = req.params.entity;
  let csvRows: unknown[][] = [];

  if (entity === 'learners') {
    csvRows.push(['Learner ID', 'Full Name', 'Email', 'Phone', 'DOB', 'Status', 'LL Number', 'Eligibility Approved']);
    for (const lp of db.learnerProfiles) {
      const u = db.users.find((x) => x.id === lp.userId);
      csvRows.push([lp.id, u?.fullName, u?.email, u?.phone, lp.dob, lp.registrationStatus, lp.llNumber || '', lp.eligibilityApproved]);
    }
  } else if (entity === 'instructors') {
    csvRows.push(['Instructor ID', 'Full Name', 'Email', 'Phone', 'Hourly Rate', 'Shift', 'Active']);
    for (const u of db.users.filter((x) => x.role === 'INSTRUCTOR')) {
      csvRows.push([u.id, u.fullName, u.email, u.phone, u.hourlyRate || 0, `${u.shiftStart}-${u.shiftEnd}`, u.isActive]);
    }
  } else if (entity === 'vehicles') {
    csvRows.push(['Registration', 'Category', 'Make', 'Model', 'Year', 'Fuel', 'Odometer Km', 'Status', 'Insurance Expiry', 'PUC Expiry', 'Fitness Expiry']);
    for (const v of db.vehicles) {
      csvRows.push([v.registrationNumber, v.category, v.make, v.model, v.year, v.fuelType, v.odometerKm, v.status, v.insuranceExpiry, v.pucExpiry, v.fitnessExpiry]);
    }
  } else if (entity === 'courses') {
    csvRows.push(['Code', 'Name', 'Category', 'Price', 'Lessons', 'Duration Min', 'Theory', 'Simulator', 'Active']);
    for (const c of db.courses) {
      csvRows.push([c.code, c.name, c.vehicleCategory, c.price, c.lessonCount, c.lessonDurationMinutes, c.theorySessions, c.simulatorSessions, c.isActive]);
    }
  } else if (entity === 'payments') {
    csvRows.push(['Payment ID', 'Date', 'Invoice ID', 'Amount', 'School Portion', 'Govt Portion', 'Method', 'Reference', 'Status']);
    for (const p of db.payments) {
      csvRows.push([p.id, p.paymentDate, p.invoiceId, p.amount, p.schoolPortion, p.governmentPortion, p.paymentMethod, p.transactionReference, p.verificationStatus]);
    }
  } else {
    res.status(400).json({ error: 'Unsupported export entity.' });
    return;
  }

  const csv = '\uFEFF' + csvRows.map((row) => row.map(csvEscape).join(',')).join('\n');
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="firstgear-${entity}-${new Date().toISOString().slice(0, 10)}.csv"`);
  res.send(csv);
});

// --- EXPLICIT DEMO SEED / CLEAN (OWNER ONLY, NEVER AUTO-RUN) ---
coreOpsRouter.post('/admin/demo-seed', requireAuth, requireRole('OWNER'), async (req: AuthedRequest, res) => {
  const result = await withTransaction((db) => loadDemoData(db, req.user!));
  res.json(result);
});

coreOpsRouter.post('/admin/demo-clear', requireAuth, requireRole('OWNER'), async (req: AuthedRequest, res) => {
  const result = await withTransaction((db) => clearDemoData(db, req.user!));
  res.json(result);
});
