import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { addAuditLog, getDb, notifyRole, pushNotification, withTransaction } from '../store.ts';
import { minutesToTime, rangesOverlap, timeToMinutes } from '../security.ts';
import {
  getLearnerProfileForUser,
  handleZodError,
  requireAuth,
  requireRole,
  type AuthedRequest,
} from '../middleware.ts';
import { SKILL_CATEGORIES, type Booking } from '../types.ts';

export const schedulingRouter = Router();

// --- MODULE 9: VEHICLES & FLEET ---
schedulingRouter.get('/vehicles', requireAuth, (_req, res) => {
  const db = getDb();
  res.json(
    db.vehicles.map((v) => ({
      ...v,
      maintenanceCount: db.vehicleMaintenance.filter((m) => m.vehicleId === v.id).length,
      openIssuesCount: db.vehicleMaintenance.filter(
        (m) => m.vehicleId === v.id && (m.status === 'Open' || m.status === 'Under Review')
      ).length,
      totalExpense: db.vehicleMaintenance
        .filter((m) => m.vehicleId === v.id)
        .reduce((acc, m) => acc + (m.cost || 0), 0),
    }))
  );
});

const vehicleSchema = z.object({
  registrationNumber: z.string().min(4).max(30),
  category: z.enum(['TWO_WHEELER', 'CAR']),
  make: z.string().min(1).max(60),
  model: z.string().min(1).max(80),
  year: z.number().int().min(1995).max(2035),
  fuelType: z.enum(['Petrol', 'Diesel', 'CNG', 'Electric']),
  insuranceExpiry: z.string().min(4),
  pucExpiry: z.string().min(4),
  fitnessExpiry: z.string().min(4),
  odometerKm: z.number().min(0).default(0),
  status: z.enum(['Available', 'Under Review', 'Maintenance', 'Out of Service']).default('Available'),
});

schedulingRouter.post('/vehicles', requireAuth, requireRole('OWNER', 'STAFF'), async (req: AuthedRequest, res) => {
  try {
    const data = vehicleSchema.parse(req.body);
    const out = await withTransaction((db) => {
      const reg = data.registrationNumber.trim().toUpperCase();
      if (db.vehicles.some((v) => v.registrationNumber.toUpperCase() === reg)) {
        return { error: 'A vehicle with this registration number already exists.' as const };
      }
      const now = new Date().toISOString();
      const vehicle = {
        id: `veh-${crypto.randomUUID()}`,
        ...data,
        registrationNumber: reg,
        createdAt: now,
        updatedAt: now,
      };
      db.vehicles.push(vehicle);
      addAuditLog(db, req.user!, 'VEHICLE_CREATED', 'vehicle', vehicle.id, null, {
        registrationNumber: reg,
        category: vehicle.category,
      });
      return { vehicle };
    });
    if ('error' in out) {
      res.status(409).json({ error: out.error });
      return;
    }
    res.status(201).json(out.vehicle);
  } catch (err) {
    if (handleZodError(res, err)) return;
    res.status(500).json({ error: 'Unable to add vehicle.' });
  }
});

schedulingRouter.patch('/vehicles/:id', requireAuth, requireRole('OWNER', 'STAFF'), async (req: AuthedRequest, res) => {
  try {
    const data = vehicleSchema.partial().parse(req.body);
    const out = await withTransaction((db) => {
      const vehicle = db.vehicles.find((v) => v.id === req.params.id);
      if (!vehicle) return { status: 404, error: 'Vehicle not found.' };
      if (data.status === 'Available' && vehicle.activeIssueId) {
        return {
          status: 400,
          error: 'Clear the active breakdown or safety issue before returning this vehicle to Available.',
        };
      }
      const oldValues = { status: vehicle.status, odometerKm: vehicle.odometerKm };
      Object.assign(vehicle, data);
      if (data.registrationNumber) vehicle.registrationNumber = data.registrationNumber.trim().toUpperCase();
      vehicle.updatedAt = new Date().toISOString();
      addAuditLog(db, req.user!, 'VEHICLE_UPDATED', 'vehicle', vehicle.id, oldValues, {
        status: vehicle.status,
        odometerKm: vehicle.odometerKm,
      });
      return { status: 200, vehicle };
    });
    if ('error' in out) {
      res.status(out.status).json({ error: out.error });
      return;
    }
    res.json(out.vehicle);
  } catch (err) {
    if (handleZodError(res, err)) return;
    res.status(500).json({ error: 'Unable to update vehicle.' });
  }
});

// Vehicle maintenance, fuel, repairs & instructor breakdown reporting
schedulingRouter.get('/vehicles/maintenance', requireAuth, requireRole('OWNER', 'STAFF', 'INSTRUCTOR'), (_req, res) => {
  const db = getDb();
  const enriched = db.vehicleMaintenance.map((m) => {
    const v = db.vehicles.find((x) => x.id === m.vehicleId);
    const reporter = db.users.find((u) => u.id === m.reportedByUserId);
    return {
      ...m,
      vehicleRegistration: v?.registrationNumber || 'Unknown',
      reportedByName: reporter?.fullName || 'Unknown',
    };
  });
  res.json(enriched);
});

const maintenanceSchema = z.object({
  vehicleId: z.string().min(1),
  type: z.enum(['Fuel', 'Service', 'Maintenance', 'Repair', 'Breakdown']),
  title: z.string().min(2).max(140),
  description: z.string().max(600).default(''),
  cost: z.number().min(0).default(0),
  odometerKm: z.number().min(0).optional(),
  date: z.string().min(4),
});

schedulingRouter.post('/vehicles/maintenance', requireAuth, requireRole('OWNER', 'STAFF', 'INSTRUCTOR'), async (req: AuthedRequest, res) => {
  try {
    const data = maintenanceSchema.parse(req.body);
    if (req.user!.role === 'INSTRUCTOR' && data.type !== 'Breakdown') {
      res.status(403).json({ error: 'Instructors can report breakdowns; maintenance costs are logged by Staff or Owner.' });
      return;
    }
    const out = await withTransaction((db) => {
      const vehicle = db.vehicles.find((v) => v.id === data.vehicleId);
      if (!vehicle) return { notFound: true as const };
      const now = new Date().toISOString();
      const isBreakdown = data.type === 'Breakdown';
      const entry = {
        id: `mnt-${crypto.randomUUID()}`,
        vehicleId: vehicle.id,
        type: data.type,
        title: data.title.trim(),
        description: data.description.trim(),
        cost: data.cost,
        odometerKm: data.odometerKm,
        date: data.date,
        status: isBreakdown ? ('Under Review' as const) : ('Resolved' as const),
        reportedByUserId: req.user!.id,
        createdAt: now,
      };
      db.vehicleMaintenance.unshift(entry);
      if (data.odometerKm && data.odometerKm > vehicle.odometerKm) {
        vehicle.odometerKm = data.odometerKm;
      }
      if (isBreakdown) {
        vehicle.status = 'Under Review';
        vehicle.activeIssueId = entry.id;
        vehicle.updatedAt = now;
        const impactedCount = db.bookings.filter(
          (b) => b.vehicleId === vehicle.id && (b.status === 'Confirmed' || b.status === 'Pending')
        ).length;
        notifyRole(
          db,
          ['OWNER', 'STAFF'],
          `Breakdown reported: ${vehicle.registrationNumber}`,
          `${req.user!.fullName} reported "${entry.title}". Vehicle locked from new bookings. ${impactedCount} booking(s) need review.`,
          'vehicle_breakdown',
          { relatedEntityType: 'vehicle', relatedEntityId: vehicle.id }
        );
      }
      addAuditLog(db, req.user!, isBreakdown ? 'VEHICLE_BREAKDOWN_REPORTED' : 'VEHICLE_MAINTENANCE_LOGGED', 'vehicle', vehicle.id, null, {
        type: entry.type,
        title: entry.title,
        cost: entry.cost,
      });
      return { entry, vehicleStatus: vehicle.status };
    });
    if ('notFound' in out) {
      res.status(404).json({ error: 'Vehicle not found.' });
      return;
    }
    res.status(201).json(out);
  } catch (err) {
    if (handleZodError(res, err)) return;
    res.status(500).json({ error: 'Unable to record vehicle log.' });
  }
});

// Clear a breakdown / safety issue so vehicle can receive bookings again
schedulingRouter.post('/vehicles/maintenance/:id/clear', requireAuth, requireRole('OWNER', 'STAFF'), async (req: AuthedRequest, res) => {
  const schema = z.object({
    resolutionNote: z.string().min(3).max(500),
    cost: z.number().min(0).optional(),
  });
  try {
    const data = schema.parse(req.body);
    const out = await withTransaction((db) => {
      const m = db.vehicleMaintenance.find((x) => x.id === req.params.id);
      if (!m) return { notFound: true as const };
      const now = new Date().toISOString();
      m.status = 'Cleared';
      m.clearedByUserId = req.user!.id;
      m.clearedAt = now;
      m.resolutionNote = data.resolutionNote.trim();
      if (data.cost !== undefined) m.cost = data.cost;
      const v = db.vehicles.find((x) => x.id === m.vehicleId);
      if (v && v.activeIssueId === m.id) {
        v.activeIssueId = undefined;
        v.status = 'Available';
        v.updatedAt = now;
      }
      addAuditLog(db, req.user!, 'VEHICLE_SAFETY_CLEARED', 'vehicle', m.vehicleId, { issueId: m.id }, { resolutionNote: m.resolutionNote });
      return { entry: m };
    });
    if ('notFound' in out) {
      res.status(404).json({ error: 'Issue record not found.' });
      return;
    }
    res.json(out.entry);
  } catch (err) {
    if (handleZodError(res, err)) return;
    res.status(500).json({ error: 'Unable to clear vehicle issue.' });
  }
});

// Traffic fines (never auto-assign responsibility!)
schedulingRouter.get('/vehicles/fines', requireAuth, requireRole('OWNER', 'STAFF'), (_req, res) => {
  const db = getDb();
  res.json(
    db.vehicleFines.map((f) => ({
      ...f,
      vehicleRegistration: db.vehicles.find((v) => v.id === f.vehicleId)?.registrationNumber || 'Unknown',
      responsibleInstructorName: f.responsibleInstructorId
        ? db.users.find((u) => u.id === f.responsibleInstructorId)?.fullName
        : undefined,
    }))
  );
});

schedulingRouter.post('/vehicles/fines', requireAuth, requireRole('OWNER', 'STAFF'), async (req: AuthedRequest, res) => {
  const schema = z.object({
    vehicleId: z.string().min(1),
    fineReference: z.string().min(2).max(80),
    date: z.string().min(4),
    reason: z.string().min(2).max(300),
    amount: z.number().min(0),
    assignmentRef: z.string().max(120).optional(),
    responsibleInstructorId: z.string().optional(),
    paymentStatus: z.enum(['Unpaid', 'Paid', 'Disputed']).default('Unpaid'),
    notes: z.string().max(400).optional(),
  });
  try {
    const data = schema.parse(req.body);
    const created = await withTransaction((db) => {
      const fine = {
        id: `fine-${crypto.randomUUID()}`,
        ...data,
        responsibleInstructorId: data.responsibleInstructorId || undefined,
        createdAt: new Date().toISOString(),
      };
      db.vehicleFines.unshift(fine);
      addAuditLog(db, req.user!, 'TRAFFIC_FINE_LOGGED', 'vehicle_fine', fine.id, null, {
        fineReference: fine.fineReference,
        amount: fine.amount,
      });
      return fine;
    });
    res.status(201).json(created);
  } catch (err) {
    if (handleZodError(res, err)) return;
    res.status(500).json({ error: 'Unable to log traffic fine.' });
  }
});

schedulingRouter.patch('/vehicles/fines/:id', requireAuth, requireRole('OWNER', 'STAFF'), async (req: AuthedRequest, res) => {
  const schema = z.object({
    paymentStatus: z.enum(['Unpaid', 'Paid', 'Disputed']).optional(),
    responsibleInstructorId: z.string().optional().or(z.literal('')),
    notes: z.string().max(400).optional(),
  });
  try {
    const data = schema.parse(req.body);
    const out = await withTransaction((db) => {
      const fine = db.vehicleFines.find((f) => f.id === req.params.id);
      if (!fine) return { notFound: true as const };
      if (data.paymentStatus) fine.paymentStatus = data.paymentStatus;
      if (data.responsibleInstructorId !== undefined) {
        fine.responsibleInstructorId = data.responsibleInstructorId || undefined;
      }
      if (data.notes !== undefined) fine.notes = data.notes;
      addAuditLog(db, req.user!, 'TRAFFIC_FINE_UPDATED', 'vehicle_fine', fine.id, null, data);
      return { fine };
    });
    if ('notFound' in out) {
      res.status(404).json({ error: 'Traffic fine not found.' });
      return;
    }
    res.json(out.fine);
  } catch (err) {
    if (handleZodError(res, err)) return;
    res.status(500).json({ error: 'Unable to update fine.' });
  }
});

// Instructor leaves
schedulingRouter.get('/instructor-leaves', requireAuth, requireRole('OWNER', 'STAFF', 'INSTRUCTOR'), (req: AuthedRequest, res) => {
  const db = getDb();
  let items = db.instructorLeaves;
  if (req.user!.role === 'INSTRUCTOR') {
    items = items.filter((l) => l.instructorId === req.user!.id);
  }
  res.json(
    items.map((l) => ({
      ...l,
      instructorName: db.users.find((u) => u.id === l.instructorId)?.fullName || 'Unknown',
    }))
  );
});

schedulingRouter.post('/instructor-leaves', requireAuth, requireRole('OWNER', 'STAFF', 'INSTRUCTOR'), async (req: AuthedRequest, res) => {
  const schema = z.object({
    instructorId: z.string().optional(),
    date: z.string().min(4),
    startTime: z.string().regex(/^\d{2}:\d{2}$/).default('06:00'),
    endTime: z.string().regex(/^\d{2}:\d{2}$/).default('20:00'),
    reason: z.string().min(2).max(300),
  });
  try {
    const data = schema.parse(req.body);
    const instructorId = req.user!.role === 'INSTRUCTOR' ? req.user!.id : data.instructorId || req.user!.id;
    const leave = await withTransaction((db) => {
      const rec = {
        id: `lv-${crypto.randomUUID()}`,
        instructorId,
        date: data.date,
        startTime: data.startTime,
        endTime: data.endTime,
        reason: data.reason.trim(),
        status: 'Approved' as const,
        createdAt: new Date().toISOString(),
      };
      db.instructorLeaves.unshift(rec);
      addAuditLog(db, req.user!, 'INSTRUCTOR_LEAVE_RECORDED', 'instructor_leave', rec.id, null, rec);
      return rec;
    });
    res.status(201).json(leave);
  } catch (err) {
    if (handleZodError(res, err)) return;
    res.status(500).json({ error: 'Unable to record leave.' });
  }
});

// --- MODULE 4: LESSON SCHEDULING & BOOKINGS ---
function checkBookingConflicts(
  db: ReturnType<typeof getDb>,
  candidate: {
    excludeBookingId?: string;
    date: string;
    startTime: string;
    endTime: string;
    instructorId: string;
    vehicleId: string;
    learnerId: string;
    ignorePendingReservation?: boolean;
  }
): string | null {
  const start = timeToMinutes(candidate.startTime);
  const end = timeToMinutes(candidate.endTime);
  const open = db.settings.operatingStartHour * 60;
  const close = db.settings.operatingEndHour * 60;
  if (start < open || end > close || end <= start) {
    return `Bookings must stay within operating hours (${String(db.settings.operatingStartHour).padStart(2, '0')}:00–${String(db.settings.operatingEndHour).padStart(2, '0')}:00).`;
  }

  const vehicle = db.vehicles.find((v) => v.id === candidate.vehicleId);
  if (!vehicle) return 'Selected vehicle does not exist.';
  if (vehicle.status !== 'Available' || vehicle.activeIssueId) {
    return `Vehicle ${vehicle.registrationNumber} is currently ${vehicle.status} and cannot accept new bookings until cleared.`;
  }

  const instructor = db.users.find((u) => u.id === candidate.instructorId && u.role === 'INSTRUCTOR' && u.isActive);
  if (!instructor) return 'Selected instructor is not active.';

  // Leave check
  const onLeave = db.instructorLeaves.some(
    (l) =>
      l.instructorId === candidate.instructorId &&
      l.status === 'Approved' &&
      l.date === candidate.date &&
      rangesOverlap(start, end, timeToMinutes(l.startTime), timeToMinutes(l.endTime))
  );
  if (onLeave) return `Instructor ${instructor.fullName} is on leave during this time slot.`;

  const nowMs = Date.now();
  for (const b of db.bookings) {
    if (b.id === candidate.excludeBookingId) continue;
    if (b.date !== candidate.date) continue;
    const activeHold =
      b.status === 'Confirmed' ||
      b.status === 'Reschedule Requested' ||
      (b.status === 'Pending' &&
        !candidate.ignorePendingReservation &&
        (!b.reservationExpiresAt || new Date(b.reservationExpiresAt).getTime() > nowMs));
    if (!activeHold) continue;
    if (!rangesOverlap(start, end, timeToMinutes(b.startTime), timeToMinutes(b.endTime))) continue;

    if (b.instructorId === candidate.instructorId) {
      return `Overlapping booking for instructor ${instructor.fullName} (${b.startTime}–${b.endTime}).`;
    }
    if (b.vehicleId === candidate.vehicleId) {
      return `Overlapping booking for vehicle ${vehicle.registrationNumber} (${b.startTime}–${b.endTime}).`;
    }
    if (b.learnerId === candidate.learnerId) {
      return `Learner already has another lesson booked during ${b.startTime}–${b.endTime}.`;
    }
  }
  return null;
}

schedulingRouter.get('/bookings', requireAuth, (req: AuthedRequest, res) => {
  const db = getDb();
  let items = db.bookings;
  if (req.user!.role === 'LEARNER') {
    const lp = getLearnerProfileForUser(req.user!.id);
    items = lp ? items.filter((b) => b.learnerId === lp.id) : [];
  } else if (req.user!.role === 'INSTRUCTOR') {
    items = items.filter((b) => b.instructorId === req.user!.id);
  }
  const status = String(req.query.status || '');
  const date = String(req.query.date || '');
  if (status) items = items.filter((b) => b.status === status);
  if (date) items = items.filter((b) => b.date === date);

  const enriched = items.map((b) => {
    const lp = db.learnerProfiles.find((l) => l.id === b.learnerId);
    const learnerUser = lp ? db.users.find((u) => u.id === lp.userId) : undefined;
    const instructor = db.users.find((u) => u.id === b.instructorId);
    const vehicle = db.vehicles.find((v) => v.id === b.vehicleId);
    const course = db.courses.find((c) => c.id === b.courseId);
    const hasRecord = db.lessonRecords.some((r) => r.bookingId === b.id);
    return {
      ...b,
      learnerName: learnerUser?.fullName || 'Unknown',
      instructorName: instructor?.fullName || 'Unknown',
      vehicleRegistration: vehicle?.registrationNumber || 'Unknown',
      vehicleModel: vehicle ? `${vehicle.make} ${vehicle.model}` : '',
      courseName: course?.name || 'Course',
      hasLessonRecord: hasRecord,
    };
  });
  res.json(enriched);
});

const createBookingSchema = z.object({
  enrollmentId: z.string().min(1),
  instructorId: z.string().min(1),
  vehicleId: z.string().min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startTime: z.string().regex(/^\d{2}:\d{2}$/),
  pickupRequested: z.boolean().default(false),
  pickupLocation: z.string().max(200).optional(),
  preferredInstructorId: z.string().optional(),
});

schedulingRouter.post('/bookings', requireAuth, requireRole('OWNER', 'STAFF', 'LEARNER'), async (req: AuthedRequest, res) => {
  try {
    const data = createBookingSchema.parse(req.body);
    const out = await withTransaction((db) => {
      const enr = db.enrollments.find((e) => e.id === data.enrollmentId);
      if (!enr) return { status: 404, error: 'Enrollment not found.' };
      if (enr.status !== 'Active') {
        return { status: 400, error: 'Bookings require an active enrollment.' };
      }
      if (enr.remainingLessons <= 0) {
        return { status: 400, error: 'No remaining lesson credits on this enrollment.' };
      }
      const lp = db.learnerProfiles.find((l) => l.id === enr.learnerId);
      if (!lp) return { status: 404, error: 'Learner not found.' };
      if (req.user!.role === 'LEARNER' && lp.userId !== req.user!.id) {
        return { status: 403, error: 'You can only book lessons for your own enrollment.' };
      }
      if (lp.registrationStatus !== 'Approved') {
        return { status: 400, error: 'Learner registration must be approved by staff before booking lessons.' };
      }
      const course = db.courses.find((c) => c.id === enr.courseId);
      const durationMinutes =
        course?.lessonDurationMinutes ||
        (course?.vehicleCategory === 'TWO_WHEELER'
          ? db.settings.scooterLessonMinutes
          : db.settings.carLessonMinutes);
      const endTime = minutesToTime(timeToMinutes(data.startTime) + durationMinutes);

      const conflict = checkBookingConflicts(db, {
        date: data.date,
        startTime: data.startTime,
        endTime,
        instructorId: data.instructorId,
        vehicleId: data.vehicleId,
        learnerId: lp.id,
      });
      if (conflict) return { status: 409, error: conflict };

      const now = new Date();
      const nowIso = now.toISOString();
      const isLearnerRequest = req.user!.role === 'LEARNER';
      const holdExpires = isLearnerRequest
        ? new Date(now.getTime() + db.settings.reservationHoldMinutes * 60 * 1000).toISOString()
        : undefined;

      const booking: Booking = {
        id: `bkg-${crypto.randomUUID()}`,
        enrollmentId: enr.id,
        learnerId: lp.id,
        courseId: enr.courseId,
        instructorId: data.instructorId,
        vehicleId: data.vehicleId,
        date: data.date,
        startTime: data.startTime,
        endTime,
        durationMinutes,
        pickupLocation: data.pickupRequested ? data.pickupLocation || lp.pickupLocation : undefined,
        pickupRequested: data.pickupRequested,
        preferredInstructorId: data.preferredInstructorId,
        status: isLearnerRequest ? 'Pending' : 'Confirmed',
        reservationExpiresAt: holdExpires,
        countedAgainstAllowance: false,
        createdByUserId: req.user!.id,
        approvedByUserId: isLearnerRequest ? undefined : req.user!.id,
        approvedAt: isLearnerRequest ? undefined : nowIso,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      db.bookings.unshift(booking);

      if (isLearnerRequest) {
        notifyRole(
          db,
          ['OWNER', 'STAFF'],
          'New booking request pending approval',
          `Booking requested for ${booking.date} (${booking.startTime}–${booking.endTime}). Temporary hold active.`,
          'booking_submitted',
          { relatedEntityType: 'booking', relatedEntityId: booking.id }
        );
      } else {
        pushNotification(
          db,
          lp.userId,
          'Lesson booking confirmed',
          `Your lesson on ${booking.date} (${booking.startTime}–${booking.endTime}) is confirmed.`,
          'booking_confirmed',
          { relatedEntityType: 'booking', relatedEntityId: booking.id, queueEmail: true }
        );
        pushNotification(
          db,
          booking.instructorId,
          'New lesson assigned',
          `Lesson assigned on ${booking.date} (${booking.startTime}–${booking.endTime}).`,
          'booking_confirmed',
          { relatedEntityType: 'booking', relatedEntityId: booking.id }
        );
      }
      addAuditLog(db, req.user!, 'BOOKING_CREATED', 'booking', booking.id, null, {
        status: booking.status,
        date: booking.date,
        startTime: booking.startTime,
        instructorId: booking.instructorId,
        vehicleId: booking.vehicleId,
      });
      return { status: 201, booking };
    });
    if ('error' in out) {
      res.status(out.status).json({ error: out.error });
      return;
    }
    res.status(201).json(out.booking);
  } catch (err) {
    if (handleZodError(res, err)) return;
    res.status(500).json({ error: 'Unable to create booking.' });
  }
});

// Recheck availability & approve or reject a booking request
schedulingRouter.post('/bookings/:id/approve', requireAuth, requireRole('OWNER', 'STAFF'), async (req: AuthedRequest, res) => {
  const out = await withTransaction((db) => {
    const booking = db.bookings.find((b) => b.id === req.params.id);
    if (!booking) return { status: 404, error: 'Booking not found.' };
    if (booking.status !== 'Pending' && booking.status !== 'Reschedule Requested') {
      return { status: 400, error: `Cannot approve booking in status ${booking.status}.` };
    }
    const targetDate = booking.rescheduleRequestedDate || booking.date;
    const targetStart = booking.rescheduleRequestedTime || booking.startTime;
    const targetEnd = minutesToTime(timeToMinutes(targetStart) + booking.durationMinutes);

    const conflict = checkBookingConflicts(db, {
      excludeBookingId: booking.id,
      date: targetDate,
      startTime: targetStart,
      endTime: targetEnd,
      instructorId: booking.instructorId,
      vehicleId: booking.vehicleId,
      learnerId: booking.learnerId,
    });
    if (conflict) return { status: 409, error: `Approval blocked: ${conflict}` };

    const now = new Date().toISOString();
    booking.date = targetDate;
    booking.startTime = targetStart;
    booking.endTime = targetEnd;
    booking.rescheduleRequestedDate = undefined;
    booking.rescheduleRequestedTime = undefined;
    booking.status = 'Confirmed';
    booking.reservationExpiresAt = undefined;
    booking.approvedByUserId = req.user!.id;
    booking.approvedAt = now;
    booking.updatedAt = now;

    const lp = db.learnerProfiles.find((l) => l.id === booking.learnerId);
    if (lp) {
      pushNotification(
        db,
        lp.userId,
        'Booking confirmed',
        `Your lesson on ${booking.date} (${booking.startTime}–${booking.endTime}) has been approved.`,
        'booking_confirmed',
        { relatedEntityType: 'booking', relatedEntityId: booking.id, queueEmail: true }
      );
    }
    pushNotification(
      db,
      booking.instructorId,
      'Lesson confirmed',
      `Lesson confirmed on ${booking.date} (${booking.startTime}–${booking.endTime}).`,
      'booking_confirmed',
      { relatedEntityType: 'booking', relatedEntityId: booking.id }
    );
    addAuditLog(db, req.user!, 'BOOKING_APPROVED', 'booking', booking.id, null, {
      date: booking.date,
      startTime: booking.startTime,
    });
    return { status: 200, booking };
  });
  if ('error' in out) {
    res.status(out.status).json({ error: out.error });
    return;
  }
  res.json(out.booking);
});

schedulingRouter.post('/bookings/:id/reject', requireAuth, requireRole('OWNER', 'STAFF'), async (req: AuthedRequest, res) => {
  const schema = z.object({ reason: z.string().min(2).max(400) });
  try {
    const data = schema.parse(req.body);
    const out = await withTransaction((db) => {
      const booking = db.bookings.find((b) => b.id === req.params.id);
      if (!booking) return { notFound: true as const };
      booking.status = 'Rejected';
      booking.rejectionReason = data.reason.trim();
      booking.reservationExpiresAt = undefined;
      booking.updatedAt = new Date().toISOString();
      const lp = db.learnerProfiles.find((l) => l.id === booking.learnerId);
      if (lp) {
        pushNotification(db, lp.userId, 'Booking request rejected', `Reason: ${booking.rejectionReason}`, 'booking_rejected', {
          relatedEntityType: 'booking',
          relatedEntityId: booking.id,
          queueEmail: true,
        });
      }
      addAuditLog(db, req.user!, 'BOOKING_REJECTED', 'booking', booking.id, null, { reason: booking.rejectionReason });
      return { booking };
    });
    if ('notFound' in out) {
      res.status(404).json({ error: 'Booking not found.' });
      return;
    }
    res.json(out.booking);
  } catch (err) {
    if (handleZodError(res, err)) return;
    res.status(500).json({ error: 'Unable to reject booking.' });
  }
});

// Reassign instructor / vehicle (e.g. after breakdown) with learner notification & audit log
schedulingRouter.post('/bookings/:id/reassign', requireAuth, requireRole('OWNER', 'STAFF'), async (req: AuthedRequest, res) => {
  const schema = z.object({
    instructorId: z.string().min(1),
    vehicleId: z.string().min(1),
    note: z.string().max(400).default('Reassigned by office staff'),
  });
  try {
    const data = schema.parse(req.body);
    const out = await withTransaction((db) => {
      const booking = db.bookings.find((b) => b.id === req.params.id);
      if (!booking) return { status: 404, error: 'Booking not found.' };
      const conflict = checkBookingConflicts(db, {
        excludeBookingId: booking.id,
        date: booking.date,
        startTime: booking.startTime,
        endTime: booking.endTime,
        instructorId: data.instructorId,
        vehicleId: data.vehicleId,
        learnerId: booking.learnerId,
      });
      if (conflict) return { status: 409, error: conflict };
      const oldValues = { instructorId: booking.instructorId, vehicleId: booking.vehicleId };
      booking.instructorId = data.instructorId;
      booking.vehicleId = data.vehicleId;
      booking.reassignmentNote = data.note;
      booking.updatedAt = new Date().toISOString();
      const lp = db.learnerProfiles.find((l) => l.id === booking.learnerId);
      if (lp) {
        pushNotification(
          db,
          lp.userId,
          'Lesson instructor or vehicle updated',
          `Your lesson on ${booking.date} (${booking.startTime}) was updated: ${data.note}`,
          'booking_reassigned',
          { relatedEntityType: 'booking', relatedEntityId: booking.id, queueEmail: true }
        );
      }
      addAuditLog(db, req.user!, 'BOOKING_REASSIGNED', 'booking', booking.id, oldValues, {
        instructorId: booking.instructorId,
        vehicleId: booking.vehicleId,
        note: data.note,
      });
      return { status: 200, booking };
    });
    if ('error' in out) {
      res.status(out.status).json({ error: out.error });
      return;
    }
    res.json(out.booking);
  } catch (err) {
    if (handleZodError(res, err)) return;
    res.status(500).json({ error: 'Unable to reassign booking.' });
  }
});

// Cancellation (<3 hrs counts against allowance)
schedulingRouter.post('/bookings/:id/cancel', requireAuth, async (req: AuthedRequest, res) => {
  const schema = z.object({ reason: z.string().min(2).max(400) });
  try {
    const data = schema.parse(req.body);
    const out = await withTransaction((db) => {
      const booking = db.bookings.find((b) => b.id === req.params.id);
      if (!booking) return { status: 404, error: 'Booking not found.' };
      if (req.user!.role === 'LEARNER') {
        const lp = getLearnerProfileForUser(req.user!.id);
        if (!lp || lp.id !== booking.learnerId) return { status: 403, error: 'Access denied.' };
      }
      if (booking.status === 'Completed' || booking.status === 'Cancelled') {
        return { status: 400, error: `Booking is already ${booking.status}.` };
      }
      const lessonStart = new Date(`${booking.date}T${booking.startTime}:00`);
      const hoursUntil = (lessonStart.getTime() - Date.now()) / (1000 * 60 * 60);
      const lateCancel =
        booking.status === 'Confirmed' && hoursUntil < db.settings.cancellationWindowHours;

      booking.status = 'Cancelled';
      booking.cancellationReason = data.reason.trim();
      booking.cancelledAt = new Date().toISOString();
      booking.countedAgainstAllowance = lateCancel;
      booking.updatedAt = booking.cancelledAt;

      if (lateCancel) {
        const enr = db.enrollments.find((e) => e.id === booking.enrollmentId);
        if (enr && enr.remainingLessons > 0) {
          enr.remainingLessons -= 1;
          enr.cancelledCountedLessons += 1;
          enr.updatedAt = booking.cancelledAt;
        }
      }
      const lp = db.learnerProfiles.find((l) => l.id === booking.learnerId);
      if (lp) {
        pushNotification(
          db,
          lp.userId,
          'Lesson cancelled',
          lateCancel
            ? `Cancelled within ${db.settings.cancellationWindowHours} hrs; counted against course allowance.`
            : `Your lesson on ${booking.date} (${booking.startTime}) has been cancelled without credit deduction.`,
          'booking_cancelled',
          { relatedEntityType: 'booking', relatedEntityId: booking.id }
        );
      }
      addAuditLog(db, req.user!, 'BOOKING_CANCELLED', 'booking', booking.id, null, {
        reason: booking.cancellationReason,
        countedAgainstAllowance: lateCancel,
      });
      return { status: 200, booking, countedAgainstAllowance: lateCancel };
    });
    if ('error' in out) {
      res.status(out.status).json({ error: out.error });
      return;
    }
    res.json(out);
  } catch (err) {
    if (handleZodError(res, err)) return;
    res.status(500).json({ error: 'Unable to cancel booking.' });
  }
});

// Reschedule request
schedulingRouter.post('/bookings/:id/reschedule', requireAuth, async (req: AuthedRequest, res) => {
  const schema = z.object({
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    startTime: z.string().regex(/^\d{2}:\d{2}$/),
    reason: z.string().max(300).optional(),
  });
  try {
    const data = schema.parse(req.body);
    const out = await withTransaction((db) => {
      const booking = db.bookings.find((b) => b.id === req.params.id);
      if (!booking) return { status: 404, error: 'Booking not found.' };
      if (req.user!.role === 'LEARNER') {
        const lp = getLearnerProfileForUser(req.user!.id);
        if (!lp || lp.id !== booking.learnerId) return { status: 403, error: 'Access denied.' };
      }
      booking.status = 'Reschedule Requested';
      booking.rescheduleRequestedDate = data.date;
      booking.rescheduleRequestedTime = data.startTime;
      booking.updatedAt = new Date().toISOString();
      notifyRole(
        db,
        ['OWNER', 'STAFF'],
        'Reschedule requested',
        `Booking ${booking.date} ${booking.startTime} requested move to ${data.date} ${data.startTime}.`,
        'booking_reschedule',
        { relatedEntityType: 'booking', relatedEntityId: booking.id }
      );
      addAuditLog(db, req.user!, 'BOOKING_RESCHEDULE_REQUESTED', 'booking', booking.id, null, data);
      return { status: 200, booking };
    });
    if ('error' in out) {
      res.status(out.status).json({ error: out.error });
      return;
    }
    res.json(out.booking);
  } catch (err) {
    if (handleZodError(res, err)) return;
    res.status(500).json({ error: 'Unable to request reschedule.' });
  }
});

// Trigger day-before lesson reminders (in-app + queued email)
schedulingRouter.post('/bookings/send-reminders', requireAuth, requireRole('OWNER', 'STAFF'), async (req: AuthedRequest, res) => {
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const targetDate = tomorrow.toISOString().slice(0, 10);
  const count = await withTransaction((db) => {
    let sent = 0;
    for (const b of db.bookings) {
      if (b.date === targetDate && b.status === 'Confirmed' && !b.reminderSentAt) {
        const lp = db.learnerProfiles.find((l) => l.id === b.learnerId);
        if (lp) {
          pushNotification(
            db,
            lp.userId,
            'Lesson reminder for tomorrow',
            `Reminder: Your driving lesson is scheduled on ${b.date} from ${b.startTime} to ${b.endTime}.`,
            'lesson_reminder',
            { relatedEntityType: 'booking', relatedEntityId: b.id, queueEmail: true }
          );
          b.reminderSentAt = new Date().toISOString();
          sent++;
        }
      }
    }
    addAuditLog(db, req.user!, 'LESSON_REMINDERS_SENT', 'booking', targetDate, null, { sent });
    return sent;
  });
  res.json({ targetDate, remindersSent: count });
});

// --- MODULE 5: LESSON RECORDS & PROGRESS (ATOMIC CREDIT DEDUCTION) ---
schedulingRouter.get('/lesson-records', requireAuth, (req: AuthedRequest, res) => {
  const db = getDb();
  let items = db.lessonRecords;
  if (req.user!.role === 'LEARNER') {
    const lp = getLearnerProfileForUser(req.user!.id);
    items = lp ? items.filter((r) => r.learnerId === lp.id && r.isPublished) : [];
  } else if (req.user!.role === 'INSTRUCTOR') {
    items = items.filter((r) => r.instructorId === req.user!.id);
  }
  res.json(
    items.map((r) => {
      const lp = db.learnerProfiles.find((l) => l.id === r.learnerId);
      const u = lp ? db.users.find((x) => x.id === lp.userId) : undefined;
      return {
        ...r,
        learnerName: u?.fullName || 'Unknown',
        instructorName: db.users.find((x) => x.id === r.instructorId)?.fullName || 'Unknown',
        vehicleRegistration: db.vehicles.find((v) => v.id === r.vehicleId)?.registrationNumber || 'Unknown',
      };
    })
  );
});

const lessonRecordSchema = z.object({
  bookingId: z.string().min(1),
  attendance: z.enum(['Present', 'Absent', 'Late']),
  skillsPractised: z.array(z.string()).default([]),
  skillRatings: z.record(z.string(), z.enum(['Needs Improvement', 'Developing', 'Good', 'Excellent'])).default({}),
  overallPerformance: z.enum(['Needs Improvement', 'Developing', 'Good', 'Excellent']),
  problems: z.string().max(500).optional(),
  remarks: z.string().max(600).optional(),
  recommendedNextPractice: z.string().max(400).optional(),
  isPublished: z.boolean().default(true),
});

schedulingRouter.post('/lesson-records', requireAuth, requireRole('OWNER', 'STAFF', 'INSTRUCTOR'), async (req: AuthedRequest, res) => {
  try {
    const data = lessonRecordSchema.parse(req.body);
    const out = await withTransaction((db) => {
      const booking = db.bookings.find((b) => b.id === data.bookingId);
      if (!booking) return { status: 404, error: 'Booking not found.' };
      if (req.user!.role === 'INSTRUCTOR' && booking.instructorId !== req.user!.id) {
        return { status: 403, error: 'You can only record lessons assigned to you.' };
      }
      if (db.lessonRecords.some((r) => r.bookingId === booking.id)) {
        return { status: 409, error: 'A lesson record already exists for this booking. Use correction edit instead.' };
      }
      const now = new Date().toISOString();
      const record = {
        id: `lr-${crypto.randomUUID()}`,
        bookingId: booking.id,
        enrollmentId: booking.enrollmentId,
        learnerId: booking.learnerId,
        instructorId: booking.instructorId,
        vehicleId: booking.vehicleId,
        date: booking.date,
        startTime: booking.startTime,
        endTime: booking.endTime,
        durationMinutes: booking.durationMinutes,
        attendance: data.attendance,
        skillsPractised: data.skillsPractised.filter((s) => (SKILL_CATEGORIES as readonly string[]).includes(s) || s.length > 0),
        skillRatings: data.skillRatings,
        overallPerformance: data.overallPerformance,
        problems: data.problems,
        remarks: data.remarks,
        recommendedNextPractice: data.recommendedNextPractice,
        isPublished: data.isPublished,
        creditDeducted: true, // atomically deducted exactly once!
        history: [],
        recordedByUserId: req.user!.id,
        createdAt: now,
        updatedAt: now,
      };
      db.lessonRecords.unshift(record);

      // Update booking & deduct lesson credit EXACTLY ONCE
      const enr = db.enrollments.find((e) => e.id === booking.enrollmentId);
      if (data.attendance === 'Absent') {
        booking.status = 'Missed';
        booking.countedAgainstAllowance = true;
        if (enr) {
          enr.missedLessons += 1;
          enr.remainingLessons = Math.max(0, enr.remainingLessons - 1);
          enr.updatedAt = now;
        }
      } else {
        booking.status = 'Completed';
        booking.countedAgainstAllowance = true;
        if (enr) {
          enr.completedLessons += 1;
          enr.remainingLessons = Math.max(0, enr.remainingLessons - 1);
          if (enr.remainingLessons === 0) {
            enr.status = 'Completed';
            enr.completedAt = now;
          }
          enr.updatedAt = now;
        }
      }
      booking.updatedAt = now;

      const lp = db.learnerProfiles.find((l) => l.id === booking.learnerId);
      if (lp && data.isPublished) {
        pushNotification(
          db,
          lp.userId,
          'Lesson progress updated',
          `Your lesson on ${booking.date} was marked ${data.attendance} (${data.overallPerformance}).`,
          'lesson_completed',
          { relatedEntityType: 'lesson_record', relatedEntityId: record.id }
        );
      }
      addAuditLog(db, req.user!, 'LESSON_RECORD_CREATED', 'lesson_record', record.id, null, {
        bookingId: booking.id,
        attendance: record.attendance,
        creditDeducted: true,
      });
      return { status: 201, record };
    });
    if ('error' in out) {
      res.status(out.status).json({ error: out.error });
      return;
    }
    res.status(201).json(out.record);
  } catch (err) {
    if (handleZodError(res, err)) return;
    res.status(500).json({ error: 'Unable to save lesson record.' });
  }
});

// Audited lesson record correction (never double-deducts credit!)
schedulingRouter.patch('/lesson-records/:id', requireAuth, requireRole('OWNER', 'STAFF', 'INSTRUCTOR'), async (req: AuthedRequest, res) => {
  const schema = z.object({
    skillsPractised: z.array(z.string()).optional(),
    skillRatings: z.record(z.string(), z.enum(['Needs Improvement', 'Developing', 'Good', 'Excellent'])).optional(),
    overallPerformance: z.enum(['Needs Improvement', 'Developing', 'Good', 'Excellent']).optional(),
    problems: z.string().max(500).optional(),
    remarks: z.string().max(600).optional(),
    recommendedNextPractice: z.string().max(400).optional(),
    isPublished: z.boolean().optional(),
    correctionNote: z.string().min(3).max(300),
  });
  try {
    const data = schema.parse(req.body);
    const out = await withTransaction((db) => {
      const record = db.lessonRecords.find((r) => r.id === req.params.id);
      if (!record) return { status: 404, error: 'Lesson record not found.' };
      if (req.user!.role === 'INSTRUCTOR' && record.instructorId !== req.user!.id) {
        return { status: 403, error: 'Access denied.' };
      }
      const prevOverall = record.overallPerformance;
      record.history.unshift({
        at: new Date().toISOString(),
        byUserId: req.user!.id,
        byName: req.user!.fullName,
        note: data.correctionNote,
        previousOverall: prevOverall,
      });
      if (data.skillsPractised) record.skillsPractised = data.skillsPractised;
      if (data.skillRatings) record.skillRatings = data.skillRatings;
      if (data.overallPerformance) record.overallPerformance = data.overallPerformance;
      if (data.problems !== undefined) record.problems = data.problems;
      if (data.remarks !== undefined) record.remarks = data.remarks;
      if (data.recommendedNextPractice !== undefined) record.recommendedNextPractice = data.recommendedNextPractice;
      if (data.isPublished !== undefined) record.isPublished = data.isPublished;
      record.updatedAt = new Date().toISOString();
      addAuditLog(db, req.user!, 'LESSON_RECORD_CORRECTED', 'lesson_record', record.id, { overallPerformance: prevOverall }, {
        overallPerformance: record.overallPerformance,
        note: data.correctionNote,
      });
      return { status: 200, record };
    });
    if ('error' in out) {
      res.status(out.status).json({ error: out.error });
      return;
    }
    res.json(out.record);
  } catch (err) {
    if (handleZodError(res, err)) return;
    res.status(500).json({ error: 'Unable to update lesson record.' });
  }
});

// --- MODULE 6: THEORY & SIMULATOR SESSIONS ---
schedulingRouter.get('/theory-sessions', requireAuth, (req: AuthedRequest, res) => {
  const db = getDb();
  let items = db.theorySimSessions;
  if (req.user!.role === 'LEARNER') {
    const lp = getLearnerProfileForUser(req.user!.id);
    items = lp ? items.filter((s) => s.learnerIds.includes(lp.id)) : [];
  } else if (req.user!.role === 'INSTRUCTOR') {
    items = items.filter((s) => s.trainerId === req.user!.id);
  }
  res.json(
    items.map((s) => ({
      ...s,
      trainerName: db.users.find((u) => u.id === s.trainerId)?.fullName || 'Unknown',
    }))
  );
});

const theorySessionSchema = z.object({
  type: z.enum(['Theory', 'Road Sign', 'Simulator']),
  title: z.string().min(2).max(160),
  courseCategory: z.enum(['TWO_WHEELER', 'CAR', 'BOTH']).default('CAR'),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startTime: z.string().regex(/^\d{2}:\d{2}$/),
  endTime: z.string().regex(/^\d{2}:\d{2}$/),
  trainerId: z.string().min(1),
  learnerIds: z.array(z.string()).default([]),
  sessionNote: z.string().max(400).optional(),
});

schedulingRouter.post('/theory-sessions', requireAuth, requireRole('OWNER', 'STAFF'), async (req: AuthedRequest, res) => {
  try {
    const data = theorySessionSchema.parse(req.body);
    const created = await withTransaction((db) => {
      const now = new Date().toISOString();
      const session = {
        id: `ts-${crypto.randomUUID()}`,
        ...data,
        attendance: {},
        remarks: {},
        status: 'Scheduled' as const,
        createdAt: now,
        updatedAt: now,
      };
      db.theorySimSessions.unshift(session);
      for (const lid of session.learnerIds) {
        const lp = db.learnerProfiles.find((l) => l.id === lid);
        if (lp) {
          pushNotification(db, lp.userId, `${session.type} session scheduled`, `${session.title} on ${session.date} (${session.startTime}–${session.endTime}).`, 'theory_scheduled', {
            relatedEntityType: 'theory_session',
            relatedEntityId: session.id,
          });
        }
      }
      addAuditLog(db, req.user!, 'THEORY_SESSION_CREATED', 'theory_session', session.id, null, {
        title: session.title,
        type: session.type,
      });
      return session;
    });
    res.status(201).json(created);
  } catch (err) {
    if (handleZodError(res, err)) return;
    res.status(500).json({ error: 'Unable to create session.' });
  }
});

schedulingRouter.patch('/theory-sessions/:id', requireAuth, requireRole('OWNER', 'STAFF', 'INSTRUCTOR'), async (req: AuthedRequest, res) => {
  const schema = z.object({
    attendance: z.record(z.string(), z.enum(['Present', 'Absent'])).optional(),
    remarks: z.record(z.string(), z.string()).optional(),
    status: z.enum(['Scheduled', 'Completed', 'Cancelled']).optional(),
    learnerIds: z.array(z.string()).optional(),
    sessionNote: z.string().max(400).optional(),
  });
  try {
    const data = schema.parse(req.body);
    const out = await withTransaction((db) => {
      const s = db.theorySimSessions.find((x) => x.id === req.params.id);
      if (!s) return { notFound: true as const };
      if (data.attendance) s.attendance = { ...s.attendance, ...data.attendance };
      if (data.remarks) s.remarks = { ...s.remarks, ...data.remarks };
      if (data.status) s.status = data.status;
      if (data.learnerIds) s.learnerIds = data.learnerIds;
      if (data.sessionNote !== undefined) s.sessionNote = data.sessionNote;
      s.updatedAt = new Date().toISOString();
      addAuditLog(db, req.user!, 'THEORY_SESSION_UPDATED', 'theory_session', s.id, null, { status: s.status });
      return { session: s };
    });
    if ('notFound' in out) {
      res.status(404).json({ error: 'Session not found.' });
      return;
    }
    res.json(out.session);
  } catch (err) {
    if (handleZodError(res, err)) return;
    res.status(500).json({ error: 'Unable to update session.' });
  }
});
