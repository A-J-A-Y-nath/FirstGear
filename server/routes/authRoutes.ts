import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { addAuditLog, getDb, notifyRole, withTransaction } from '../store.ts';
import {
  evaluateEligibility,
  hashPassword,
  sanitizeUser,
  signJwt,
  verifyPassword,
} from '../security.ts';
import { handleZodError, requireAuth, type AuthedRequest } from '../middleware.ts';

export const authRouter = Router();

// Public school metadata + setup status (NO sensitive secrets!)
authRouter.get('/public/bootstrap', (_req, res) => {
  const db = getDb();
  const hasOwner = db.users.some((u) => u.role === 'OWNER');
  res.json({
    setupRequired: !hasOwner,
    demoSeeded: db.meta.demoSeeded,
    school: {
      schoolName: db.settings.schoolName,
      tagline: db.settings.tagline,
      address: db.settings.address,
      phone: db.settings.phone,
      email: db.settings.email,
      operatingStartHour: db.settings.operatingStartHour,
      operatingEndHour: db.settings.operatingEndHour,
      workingDays: db.settings.workingDays,
      carLessonMinutes: db.settings.carLessonMinutes,
      scooterLessonMinutes: db.settings.scooterLessonMinutes,
      cancellationWindowHours: db.settings.cancellationWindowHours,
      minLlWaitingDays: db.settings.minLlWaitingDays,
      llValidityMonths: db.settings.llValidityMonths,
    },
    courses: db.courses.filter((c) => c.isActive),
  });
});

// Public enquiry capture from website Contact / Course pages
const publicEnquirySchema = z.object({
  name: z.string().min(2).max(120),
  phone: z.string().min(7).max(20),
  email: z.string().email().optional().or(z.literal('')),
  dob: z.string().optional().or(z.literal('')),
  preferredVehicle: z.enum(['TWO_WHEELER', 'CAR', 'BOTH']).default('CAR'),
  courseId: z.string().optional().or(z.literal('')),
  llStatus: z.enum(['None', 'Applied', 'Active', 'Expired']).default('None'),
  preferredTiming: z.string().max(80).optional().or(z.literal('')),
  pickupLocation: z.string().max(200).optional().or(z.literal('')),
  notes: z.string().max(1000).optional().or(z.literal('')),
});

authRouter.post('/public/enquiries', async (req, res) => {
  try {
    const data = publicEnquirySchema.parse(req.body);
    const created = await withTransaction((db) => {
      const now = new Date().toISOString();
      const id = `enq-${crypto.randomUUID()}`;
      const enquiry = {
        id,
        name: data.name.trim(),
        phone: data.phone.trim(),
        email: data.email?.trim() || undefined,
        dob: data.dob || undefined,
        preferredVehicle: data.preferredVehicle,
        courseId: data.courseId || undefined,
        llStatus: data.llStatus,
        preferredTiming: data.preferredTiming || undefined,
        pickupLocation: data.pickupLocation || undefined,
        source: 'Website' as const,
        notes: data.notes || undefined,
        status: 'New' as const,
        history: [
          {
            at: now,
            byUserId: 'public',
            byName: 'Website Visitor',
            note: 'Enquiry submitted through public website.',
            statusTo: 'New' as const,
          },
        ],
        createdAt: now,
        updatedAt: now,
      };
      db.enquiries.unshift(enquiry);
      notifyRole(
        db,
        ['OWNER', 'STAFF'],
        'New website enquiry',
        `${enquiry.name} (${enquiry.phone}) submitted a ${enquiry.preferredVehicle === 'TWO_WHEELER' ? 'Two-Wheeler' : 'Car'} enquiry.`,
        'enquiry_new',
        { relatedEntityType: 'enquiry', relatedEntityId: id }
      );
      return enquiry;
    });
    res.status(201).json({
      id: created.id,
      message: 'Enquiry received. Our office staff will contact you manually.',
    });
  } catch (err) {
    if (handleZodError(res, err)) return;
    res.status(500).json({ error: 'Unable to submit enquiry.' });
  }
});

// One-time secure first-run Owner setup (locks atomically once an Owner exists)
const setupOwnerSchema = z.object({
  fullName: z.string().min(2).max(120),
  email: z.string().email(),
  phone: z.string().min(7).max(20).optional().or(z.literal('')),
  password: z.string().min(8).max(128),
});

authRouter.post('/auth/setup-owner', async (req, res) => {
  try {
    const data = setupOwnerSchema.parse(req.body);
    const result = await withTransaction((db) => {
      if (db.users.some((u) => u.role === 'OWNER')) {
        return { conflict: true as const };
      }
      const now = new Date().toISOString();
      const user = {
        id: `user-${crypto.randomUUID()}`,
        email: data.email.trim().toLowerCase(),
        fullName: data.fullName.trim(),
        phone: data.phone?.trim() || '',
        passwordHash: hashPassword(data.password),
        role: 'OWNER' as const,
        isActive: true,
        createdAt: now,
        updatedAt: now,
      };
      db.users.push(user);
      db.meta.ownerClaimed = true;
      addAuditLog(db, user, 'OWNER_ACCOUNT_INITIALIZED', 'user', user.id, null, {
        email: user.email,
        fullName: user.fullName,
      });
      const { token, claims } = signJwt({
        sub: user.id,
        role: user.role,
        email: user.email,
        name: user.fullName,
      });
      return { conflict: false as const, user: sanitizeUser(user), token, expiresAt: claims.exp };
    });

    if (result.conflict) {
      res.status(409).json({
        error: 'An Owner account already exists. Please sign in instead.',
      });
      return;
    }
    res.status(201).json(result);
  } catch (err) {
    if (handleZodError(res, err)) return;
    res.status(500).json({ error: 'Unable to initialize Owner account.' });
  }
});

// Login
const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

authRouter.post('/auth/login', async (req, res) => {
  try {
    const data = loginSchema.parse(req.body);
    const email = data.email.trim().toLowerCase();
    const db = getDb();
    const user = db.users.find((u) => u.email.toLowerCase() === email);
    if (!user || !verifyPassword(data.password, user.passwordHash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }
    if (!user.isActive) {
      res.status(403).json({ error: 'This account has been deactivated. Contact the Owner.' });
      return;
    }
    const { token, claims } = signJwt({
      sub: user.id,
      role: user.role,
      email: user.email,
      name: user.fullName,
    });
    const learnerProfile = db.learnerProfiles.find((lp) => lp.userId === user.id) || null;
    await withTransaction((d) => {
      addAuditLog(d, user, 'USER_LOGIN', 'user', user.id);
    });
    res.json({
      token,
      expiresAt: claims.exp,
      user: sanitizeUser(user),
      learnerProfile,
    });
  } catch (err) {
    if (handleZodError(res, err)) return;
    res.status(500).json({ error: 'Unable to sign in.' });
  }
});

// Public Learner / Parent self-registration (separate from course admission!)
const registerSchema = z.object({
  fullName: z.string().min(2).max(120),
  email: z.string().email(),
  phone: z.string().min(7).max(20),
  password: z.string().min(8).max(128),
  dob: z.string().min(4),
  address: z.string().min(5).max(300),
  emergencyContactName: z.string().min(2).max(120),
  emergencyContactPhone: z.string().min(7).max(20),
  parentGuardianName: z.string().max(120).optional().or(z.literal('')),
  parentGuardianPhone: z.string().max(20).optional().or(z.literal('')),
  parentGuardianRelation: z.string().max(60).optional().or(z.literal('')),
  preferredVehicle: z.enum(['TWO_WHEELER', 'CAR', 'BOTH']).default('CAR'),
  llNumber: z.string().max(60).optional().or(z.literal('')),
  llIssueDate: z.string().optional().or(z.literal('')),
  llExpiryDate: z.string().optional().or(z.literal('')),
  preferredTiming: z.string().max(80).optional().or(z.literal('')),
  pickupLocation: z.string().max(200).optional().or(z.literal('')),
});

authRouter.post('/auth/register', async (req, res) => {
  try {
    const data = registerSchema.parse(req.body);
    const email = data.email.trim().toLowerCase();
    const out = await withTransaction((db) => {
      if (db.users.some((u) => u.email.toLowerCase() === email)) {
        return { error: 'An account with this email already exists.' as const };
      }
      const now = new Date().toISOString();
      const userId = `user-${crypto.randomUUID()}`;
      const learnerId = `lrn-${crypto.randomUUID()}`;
      const user = {
        id: userId,
        email,
        fullName: data.fullName.trim(),
        phone: data.phone.trim(),
        passwordHash: hashPassword(data.password),
        role: 'LEARNER' as const,
        isActive: true,
        createdAt: now,
        updatedAt: now,
      };
      const eligibility = evaluateEligibility(data.dob, data.preferredVehicle, db.settings);
      const profile = {
        id: learnerId,
        userId,
        dob: data.dob,
        address: data.address.trim(),
        emergencyContactName: data.emergencyContactName.trim(),
        emergencyContactPhone: data.emergencyContactPhone.trim(),
        parentGuardianName: data.parentGuardianName?.trim() || undefined,
        parentGuardianPhone: data.parentGuardianPhone?.trim() || undefined,
        parentGuardianRelation: data.parentGuardianRelation?.trim() || undefined,
        llNumber: data.llNumber?.trim() || undefined,
        llIssueDate: data.llIssueDate || undefined,
        llExpiryDate: data.llExpiryDate || undefined,
        registrationStatus: 'Pending' as const,
        eligibilityApproved: false,
        preferredVehicle: data.preferredVehicle,
        preferredTiming: data.preferredTiming || undefined,
        pickupLocation: data.pickupLocation || undefined,
        createdAt: now,
        updatedAt: now,
      };
      db.users.push(user);
      db.learnerProfiles.push(profile);
      notifyRole(
        db,
        ['OWNER', 'STAFF'],
        'New learner registration pending',
        `${user.fullName} registered and awaits document verification and approval.`,
        'registration_submitted',
        { relatedEntityType: 'learner', relatedEntityId: learnerId }
      );
      addAuditLog(db, user, 'LEARNER_SELF_REGISTERED', 'learner', learnerId, null, {
        email: user.email,
        registrationStatus: 'Pending',
        eligibilityWarnings: eligibility.warnings,
      });
      const { token, claims } = signJwt({
        sub: user.id,
        role: user.role,
        email: user.email,
        name: user.fullName,
      });
      return {
        user: sanitizeUser(user),
        learnerProfile: profile,
        eligibility,
        token,
        expiresAt: claims.exp,
      };
    });

    if ('error' in out) {
      res.status(409).json({ error: out.error });
      return;
    }
    res.status(201).json(out);
  } catch (err) {
    if (handleZodError(res, err)) return;
    res.status(500).json({ error: 'Unable to complete registration.' });
  }
});

authRouter.get('/auth/me', requireAuth, (req: AuthedRequest, res) => {
  const db = getDb();
  const user = req.user!;
  const learnerProfile = db.learnerProfiles.find((lp) => lp.userId === user.id) || null;
  const eligibility = learnerProfile
    ? evaluateEligibility(
        learnerProfile.dob,
        learnerProfile.preferredVehicle || 'CAR',
        db.settings
      )
    : null;
  const unreadNotifications = db.notifications.filter(
    (n) => n.userId === user.id && n.channel === 'in_app' && !n.isRead
  ).length;
  res.json({
    user: sanitizeUser(user),
    learnerProfile,
    eligibility,
    unreadNotifications,
  });
});

authRouter.post('/auth/logout', requireAuth, async (req: AuthedRequest, res) => {
  await withTransaction((db) => {
    if (req.tokenJti && req.tokenExp) {
      db.revokedTokens.push({
        jti: req.tokenJti,
        expiresAt: new Date(req.tokenExp * 1000).toISOString(),
      });
    }
    addAuditLog(db, req.user!, 'USER_LOGOUT', 'user', req.user!.id);
  });
  res.json({ ok: true });
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8).max(128),
});

authRouter.post('/auth/change-password', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const data = changePasswordSchema.parse(req.body);
    const result = await withTransaction((db) => {
      const user = db.users.find((u) => u.id === req.user!.id);
      if (!user || !verifyPassword(data.currentPassword, user.passwordHash)) {
        return { ok: false as const };
      }
      user.passwordHash = hashPassword(data.newPassword);
      user.updatedAt = new Date().toISOString();
      addAuditLog(db, user, 'PASSWORD_CHANGED', 'user', user.id);
      return { ok: true as const };
    });
    if (!result.ok) {
      res.status(400).json({ error: 'Current password is incorrect.' });
      return;
    }
    res.json({ ok: true, message: 'Password updated successfully.' });
  } catch (err) {
    if (handleZodError(res, err)) return;
    res.status(500).json({ error: 'Unable to change password.' });
  }
});
