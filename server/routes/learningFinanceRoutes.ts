import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import {
  addAuditLog,
  getDb,
  nextInvoiceNumber,
  nextTicketNumber,
  notifyRole,
  pushNotification,
  withTransaction,
} from '../store.ts';
import {
  getLearnerProfileForUser,
  handleZodError,
  requireAuth,
  requireRole,
  type AuthedRequest,
} from '../middleware.ts';
import type { Invoice, InvoiceLineItem } from '../types.ts';

export const learningFinanceRouter = Router();

// --- MODULE 7: LEARNER'S LICENCE PRACTICE TESTS ---
learningFinanceRouter.get('/practice/questions', requireAuth, (req: AuthedRequest, res) => {
  const db = getDb();
  const includeAnswers = req.user!.role === 'OWNER' || req.user!.role === 'STAFF';
  const list = includeAnswers
    ? db.practiceQuestions
    : db.practiceQuestions
        .filter((q) => q.isActive)
        .map(({ correctIndex: _c, explanation: _e, ...safe }) => safe);
  res.json(list);
});

const questionSchema = z.object({
  category: z.enum(['Road Signs', 'Traffic Rules', 'Safety']),
  prompt: z.string().min(5).max(400),
  options: z.array(z.string().min(1).max(200)).min(2).max(6),
  correctIndex: z.number().int().min(0).max(5),
  explanation: z.string().min(3).max(500),
  signCode: z.string().max(40).optional(),
  isActive: z.boolean().default(true),
});

learningFinanceRouter.post('/practice/questions', requireAuth, requireRole('OWNER', 'STAFF'), async (req: AuthedRequest, res) => {
  try {
    const data = questionSchema.parse(req.body);
    if (data.correctIndex >= data.options.length) {
      res.status(400).json({ error: 'Correct option index is out of bounds.' });
      return;
    }
    const created = await withTransaction((db) => {
      const q = {
        id: `pq-${crypto.randomUUID()}`,
        ...data,
        createdByUserId: req.user!.id,
        createdAt: new Date().toISOString(),
      };
      db.practiceQuestions.unshift(q);
      addAuditLog(db, req.user!, 'PRACTICE_QUESTION_CREATED', 'practice_question', q.id, null, { category: q.category });
      return q;
    });
    res.status(201).json(created);
  } catch (err) {
    if (handleZodError(res, err)) return;
    res.status(500).json({ error: 'Unable to add question.' });
  }
});

learningFinanceRouter.patch('/practice/questions/:id', requireAuth, requireRole('OWNER', 'STAFF'), async (req: AuthedRequest, res) => {
  try {
    const data = questionSchema.partial().parse(req.body);
    const out = await withTransaction((db) => {
      const q = db.practiceQuestions.find((x) => x.id === req.params.id);
      if (!q) return { notFound: true as const };
      Object.assign(q, data);
      addAuditLog(db, req.user!, 'PRACTICE_QUESTION_UPDATED', 'practice_question', q.id);
      return { question: q };
    });
    if ('notFound' in out) {
      res.status(404).json({ error: 'Question not found.' });
      return;
    }
    res.json(out.question);
  } catch (err) {
    if (handleZodError(res, err)) return;
    res.status(500).json({ error: 'Unable to update question.' });
  }
});

learningFinanceRouter.post('/practice/attempts', requireAuth, async (req: AuthedRequest, res) => {
  const schema = z.object({
    startedAt: z.string(),
    durationSeconds: z.number().int().min(1).max(7200),
    answers: z.array(
      z.object({
        questionId: z.string(),
        selectedIndex: z.number().int().min(-1).max(5),
      })
    ),
  });
  try {
    const data = schema.parse(req.body);
    const result = await withTransaction((db) => {
      const lp = getLearnerProfileForUser(req.user!.id);
      const graded = data.answers.map((a) => {
        const q = db.practiceQuestions.find((x) => x.id === a.questionId);
        const isCorrect = Boolean(q && a.selectedIndex === q.correctIndex);
        return {
          questionId: a.questionId,
          selectedIndex: a.selectedIndex,
          isCorrect,
          correctIndex: q?.correctIndex ?? -1,
          explanation: q?.explanation ?? '',
          prompt: q?.prompt ?? '',
          options: q?.options ?? [],
        };
      });
      const correctCount = graded.filter((g) => g.isCorrect).length;
      const totalQuestions = graded.length;
      const scorePercent = totalQuestions > 0 ? Math.round((correctCount / totalQuestions) * 100) : 0;
      const attempt = {
        id: `att-${crypto.randomUUID()}`,
        learnerId: lp?.id,
        userId: req.user!.id,
        startedAt: data.startedAt,
        completedAt: new Date().toISOString(),
        durationSeconds: data.durationSeconds,
        totalQuestions,
        correctCount,
        scorePercent,
        answers: graded.map(({ questionId, selectedIndex, isCorrect }) => ({
          questionId,
          selectedIndex,
          isCorrect,
        })),
      };
      db.practiceAttempts.unshift(attempt);
      return {
        attempt,
        review: graded,
        disclaimer:
          'This internal readiness indicator is for practice only and is not official RTO pass criteria.',
      };
    });
    res.status(201).json(result);
  } catch (err) {
    if (handleZodError(res, err)) return;
    res.status(500).json({ error: 'Unable to submit practice attempt.' });
  }
});

learningFinanceRouter.get('/practice/attempts', requireAuth, (req: AuthedRequest, res) => {
  const db = getDb();
  const items =
    req.user!.role === 'OWNER' || req.user!.role === 'STAFF'
      ? db.practiceAttempts
      : db.practiceAttempts.filter((a) => a.userId === req.user!.id);
  res.json(items);
});

// --- MODULE 8: RTO MANAGEMENT ---
learningFinanceRouter.get('/rto', requireAuth, (req: AuthedRequest, res) => {
  const db = getDb();
  let items = db.rtoApplications;
  if (req.user!.role === 'LEARNER') {
    const lp = getLearnerProfileForUser(req.user!.id);
    items = lp ? items.filter((r) => r.learnerId === lp.id) : [];
  } else if (req.user!.role === 'INSTRUCTOR') {
    items = items.filter((r) => r.assignedInstructorId === req.user!.id);
  }
  const now = Date.now();
  res.json(
    items.map((r) => {
      const lp = db.learnerProfiles.find((l) => l.id === r.learnerId);
      const u = lp ? db.users.find((x) => x.id === lp.userId) : undefined;
      let eligibleDate: string | null = null;
      let isEligibleForTest = false;
      if (r.llIssueDate) {
        const d = new Date(r.llIssueDate);
        d.setDate(d.getDate() + db.settings.minLlWaitingDays);
        eligibleDate = d.toISOString().slice(0, 10);
        const expiryOk = !r.llExpiryDate || new Date(r.llExpiryDate).getTime() >= now;
        isEligibleForTest = d.getTime() <= now && expiryOk;
      }
      return {
        ...r,
        learnerName: u?.fullName || 'Unknown',
        instructorName: r.assignedInstructorId
          ? db.users.find((x) => x.id === r.assignedInstructorId)?.fullName
          : undefined,
        vehicleRegistration: r.testVehicleId
          ? db.vehicles.find((v) => v.id === r.testVehicleId)?.registrationNumber
          : undefined,
        eligibleDate,
        isEligibleForTest,
      };
    })
  );
});

const rtoSchema = z.object({
  learnerId: z.string().min(1),
  enrollmentId: z.string().optional(),
  vehicleCategory: z.enum(['TWO_WHEELER', 'CAR', 'BOTH']).default('CAR'),
  applicationStatus: z
    .enum(['Not Started', 'LL Applied', 'LL Issued', 'Test Scheduled', 'Passed', 'Failed'])
    .default('LL Applied'),
  llAppliedDate: z.string().optional(),
  llNumber: z.string().max(60).optional(),
  llIssueDate: z.string().optional(),
  llExpiryDate: z.string().optional(),
  testDate: z.string().optional(),
  testTime: z.string().optional(),
  assignedInstructorId: z.string().optional(),
  testVehicleId: z.string().optional(),
  result: z.enum(['Pending', 'Pass', 'Fail']).default('Pending'),
  resultRemarks: z.string().max(400).optional(),
  licenceNumber: z.string().max(60).optional(),
  extraLessonsRecommended: z.number().int().min(0).max(30).default(0),
});

learningFinanceRouter.post('/rto', requireAuth, requireRole('OWNER', 'STAFF'), async (req: AuthedRequest, res) => {
  try {
    const data = rtoSchema.parse(req.body);
    const created = await withTransaction((db) => {
      const now = new Date().toISOString();
      let llExpiryDate = data.llExpiryDate;
      if (data.llIssueDate && !llExpiryDate) {
        const d = new Date(data.llIssueDate);
        d.setMonth(d.getMonth() + db.settings.llValidityMonths);
        llExpiryDate = d.toISOString().slice(0, 10);
      }
      const rec = {
        id: `rto-${crypto.randomUUID()}`,
        ...data,
        llExpiryDate,
        attemptNumber: 1,
        history: [
          {
            at: now,
            byUserId: req.user!.id,
            byName: req.user!.fullName,
            note: `RTO tracking record created (${data.applicationStatus}).`,
          },
        ],
        createdAt: now,
        updatedAt: now,
      };
      db.rtoApplications.unshift(rec);
      addAuditLog(db, req.user!, 'RTO_RECORD_CREATED', 'rto', rec.id, null, { status: rec.applicationStatus });
      return rec;
    });
    res.status(201).json(created);
  } catch (err) {
    if (handleZodError(res, err)) return;
    res.status(500).json({ error: 'Unable to create RTO record.' });
  }
});

learningFinanceRouter.patch('/rto/:id', requireAuth, requireRole('OWNER', 'STAFF'), async (req: AuthedRequest, res) => {
  try {
    const data = rtoSchema.partial().parse(req.body);
    const out = await withTransaction((db) => {
      const rec = db.rtoApplications.find((x) => x.id === req.params.id);
      if (!rec) return { notFound: true as const };
      const now = new Date().toISOString();
      const prevStatus = rec.applicationStatus;
      Object.assign(rec, data);
      if (data.llIssueDate && !data.llExpiryDate) {
        const d = new Date(data.llIssueDate);
        d.setMonth(d.getMonth() + db.settings.llValidityMonths);
        rec.llExpiryDate = d.toISOString().slice(0, 10);
      }
      if (data.result === 'Pass') rec.applicationStatus = 'Passed';
      if (data.result === 'Fail') {
        rec.applicationStatus = 'Failed';
        rec.attemptNumber += 1;
      }
      if (rec.llNumber) {
        const lp = db.learnerProfiles.find((l) => l.id === rec.learnerId);
        if (lp) {
          lp.llNumber = rec.llNumber;
          lp.llIssueDate = rec.llIssueDate;
          lp.llExpiryDate = rec.llExpiryDate;
        }
      }
      rec.history.unshift({
        at: now,
        byUserId: req.user!.id,
        byName: req.user!.fullName,
        note: `Updated (${prevStatus} → ${rec.applicationStatus})${data.resultRemarks ? `: ${data.resultRemarks}` : ''}`,
      });
      rec.updatedAt = now;
      const lp = db.learnerProfiles.find((l) => l.id === rec.learnerId);
      if (lp) {
        pushNotification(
          db,
          lp.userId,
          `RTO status update: ${rec.applicationStatus}`,
          data.resultRemarks ||
            (rec.testDate ? `Test date: ${rec.testDate}. Please carry original documents.` : 'Your RTO application has been updated.'),
          'rto_update',
          { relatedEntityType: 'rto', relatedEntityId: rec.id, queueEmail: true }
        );
      }
      addAuditLog(db, req.user!, 'RTO_RECORD_UPDATED', 'rto', rec.id, { status: prevStatus }, { status: rec.applicationStatus, result: rec.result });
      return { record: rec };
    });
    if ('notFound' in out) {
      res.status(404).json({ error: 'RTO record not found.' });
      return;
    }
    res.json(out.record);
  } catch (err) {
    if (handleZodError(res, err)) return;
    res.status(500).json({ error: 'Unable to update RTO record.' });
  }
});

// --- MODULE 10: FINANCIAL MANAGEMENT (INVOICES, PAYMENTS, REFUNDS) ---
function recomputeInvoice(inv: Invoice, payments: ReturnType<typeof getDb>['payments'], refunds: ReturnType<typeof getDb>['refunds']): void {
  const verifiedPaid = payments
    .filter((p) => p.invoiceId === inv.id && p.verificationStatus === 'Verified')
    .reduce((sum, p) => sum + p.amount, 0);
  const approvedRefunds = refunds
    .filter((r) => r.invoiceId === inv.id && r.status === 'Approved')
    .reduce((sum, r) => sum + r.amount, 0);
  inv.paidAmount = Math.round(verifiedPaid * 100) / 100;
  inv.refundedAmount = Math.round(approvedRefunds * 100) / 100;
  const netPaid = inv.paidAmount - inv.refundedAmount;
  inv.outstandingBalance = Math.max(0, Math.round((inv.totalAmount - netPaid) * 100) / 100);
  if (approvedRefunds >= verifiedPaid && verifiedPaid > 0) {
    inv.status = 'Refunded';
  } else if (inv.outstandingBalance <= 0 && inv.totalAmount > 0) {
    inv.status = 'Paid';
  } else if (netPaid > 0) {
    inv.status = 'Partially Paid';
  } else {
    inv.status = 'Unpaid';
  }
}

learningFinanceRouter.get('/invoices', requireAuth, (req: AuthedRequest, res) => {
  const db = getDb();
  let items = db.invoices;
  if (req.user!.role === 'LEARNER') {
    const lp = getLearnerProfileForUser(req.user!.id);
    items = lp ? items.filter((i) => i.learnerId === lp.id) : [];
  } else if (req.user!.role === 'INSTRUCTOR') {
    res.status(403).json({ error: 'Access denied.' });
    return;
  }
  res.json(
    items.map((inv) => {
      const lp = db.learnerProfiles.find((l) => l.id === inv.learnerId);
      const u = lp ? db.users.find((x) => x.id === lp.userId) : undefined;
      return {
        ...inv,
        learnerName: u?.fullName || 'Unknown',
        learnerEmail: u?.email || '',
        payments: db.payments.filter((p) => p.invoiceId === inv.id),
      };
    })
  );
});

const invoiceCreateSchema = z.object({
  learnerId: z.string().min(1),
  enrollmentId: z.string().optional(),
  dueDate: z.string().min(4),
  lineItems: z
    .array(
      z.object({
        description: z.string().min(2).max(200),
        category: z.enum(['School Fee', 'Extra Lesson', 'Service Charge', 'Government/RTO Fee', 'Refresher']),
        amount: z.number().positive(),
        taxable: z.boolean().default(true),
      })
    )
    .min(1),
  notes: z.string().max(400).optional(),
});

learningFinanceRouter.post('/invoices', requireAuth, requireRole('OWNER', 'STAFF'), async (req: AuthedRequest, res) => {
  try {
    const data = invoiceCreateSchema.parse(req.body);
    const created = await withTransaction((db) => {
      const now = new Date().toISOString();
      const lineItems: InvoiceLineItem[] = data.lineItems.map((li) => ({
        id: `li-${crypto.randomUUID()}`,
        ...li,
        // Government/RTO pass-through fees are NEVER taxed as school revenue
        taxable: li.category === 'Government/RTO Fee' ? false : li.taxable,
      }));
      const schoolSubtotal = lineItems
        .filter((li) => li.category !== 'Government/RTO Fee')
        .reduce((s, li) => s + li.amount, 0);
      const governmentFeesTotal = lineItems
        .filter((li) => li.category === 'Government/RTO Fee')
        .reduce((s, li) => s + li.amount, 0);
      const taxableSubtotal = lineItems
        .filter((li) => li.taxable)
        .reduce((s, li) => s + li.amount, 0);
      const gstRate = db.settings.gstEnabled ? db.settings.gstRatePercent : 0;
      const gstAmount = Math.round(((taxableSubtotal * gstRate) / 100) * 100) / 100;
      const totalAmount = Math.round((schoolSubtotal + governmentFeesTotal + gstAmount) * 100) / 100;

      const inv: Invoice = {
        id: `inv-${crypto.randomUUID()}`,
        invoiceNumber: nextInvoiceNumber(db),
        learnerId: data.learnerId,
        enrollmentId: data.enrollmentId,
        issueDate: now.slice(0, 10),
        dueDate: data.dueDate,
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
        notes: data.notes,
        createdByUserId: req.user!.id,
        createdAt: now,
        updatedAt: now,
      };
      db.invoices.unshift(inv);
      const lp = db.learnerProfiles.find((l) => l.id === inv.learnerId);
      if (lp) {
        pushNotification(
          db,
          lp.userId,
          `Invoice ${inv.invoiceNumber} generated`,
          `Total ₹${inv.totalAmount.toLocaleString('en-IN')} (School: ₹${schoolSubtotal}, Govt/RTO: ₹${governmentFeesTotal}, GST: ₹${gstAmount}).`,
          'invoice_generated',
          { relatedEntityType: 'invoice', relatedEntityId: inv.id, queueEmail: true }
        );
      }
      addAuditLog(db, req.user!, 'INVOICE_CREATED', 'invoice', inv.id, null, {
        invoiceNumber: inv.invoiceNumber,
        schoolSubtotal,
        governmentFeesTotal,
        gstAmount,
        totalAmount,
      });
      return inv;
    });
    res.status(201).json(created);
  } catch (err) {
    if (handleZodError(res, err)) return;
    res.status(500).json({ error: 'Unable to create invoice.' });
  }
});

// Record payment (duplicate reference protection + separate govt fee accounting!)
learningFinanceRouter.get('/payments', requireAuth, requireRole('OWNER', 'STAFF', 'LEARNER'), (req: AuthedRequest, res) => {
  const db = getDb();
  let items = db.payments;
  if (req.user!.role === 'LEARNER') {
    const lp = getLearnerProfileForUser(req.user!.id);
    items = lp ? items.filter((p) => p.learnerId === lp.id) : [];
  }
  res.json(
    items.map((p) => {
      const inv = db.invoices.find((i) => i.id === p.invoiceId);
      const lp = db.learnerProfiles.find((l) => l.id === p.learnerId);
      const u = lp ? db.users.find((x) => x.id === lp.userId) : undefined;
      return {
        ...p,
        invoiceNumber: inv?.invoiceNumber || 'N/A',
        learnerName: u?.fullName || 'Unknown',
      };
    })
  );
});

const paymentSchema = z.object({
  invoiceId: z.string().min(1),
  amount: z.number().positive(),
  paymentMethod: z.enum(['Cash', 'UPI', 'Card', 'Bank Transfer', 'Online Gateway']),
  paymentDate: z.string().min(4),
  transactionReference: z.string().min(3).max(120),
  governmentPortion: z.number().min(0).optional(),
  notes: z.string().max(400).optional(),
});

learningFinanceRouter.post('/payments', requireAuth, requireRole('OWNER', 'STAFF', 'LEARNER'), async (req: AuthedRequest, res) => {
  try {
    const data = paymentSchema.parse(req.body);
    const out = await withTransaction((db) => {
      const inv = db.invoices.find((i) => i.id === data.invoiceId);
      if (!inv) return { status: 404, error: 'Invoice not found.' };
      if (req.user!.role === 'LEARNER') {
        const lp = db.learnerProfiles.find((l) => l.userId === req.user!.id);
        if (!lp || lp.id !== inv.learnerId) return { status: 403, error: 'Access denied.' };
        if (data.paymentMethod !== 'Online Gateway') {
          return { status: 400, error: 'Learners may submit online gateway references; offline payments are recorded by Office Staff.' };
        }
      }
      const refClean = data.transactionReference.trim();
      if (db.payments.some((p) => p.transactionReference.toLowerCase() === refClean.toLowerCase())) {
        return { status: 409, error: 'Duplicate transaction reference detected. Payment already recorded.' };
      }
      if (data.amount > inv.outstandingBalance + 0.01) {
        return { status: 400, error: `Amount exceeds outstanding balance of ₹${inv.outstandingBalance}.` };
      }

      // Compute separate government vs school portion cleanly
      const prevGovtPaid = db.payments
        .filter((p) => p.invoiceId === inv.id && p.verificationStatus === 'Verified')
        .reduce((s, p) => s + p.governmentPortion, 0);
      const remainingGovt = Math.max(0, inv.governmentFeesTotal - prevGovtPaid);
      const govtPortion =
        data.governmentPortion !== undefined
          ? Math.min(data.governmentPortion, remainingGovt, data.amount)
          : Math.min(remainingGovt, data.amount);
      const schoolPortion = Math.round((data.amount - govtPortion) * 100) / 100;

      // Online Gateway payments require backend verification when keys aren't live
      const isOnlineLearnerSubmission =
        data.paymentMethod === 'Online Gateway' && !db.settings.onlineGatewayEnabled;

      const payment = {
        id: `pay-${crypto.randomUUID()}`,
        invoiceId: inv.id,
        learnerId: inv.learnerId,
        amount: Math.round(data.amount * 100) / 100,
        schoolPortion,
        governmentPortion: Math.round(govtPortion * 100) / 100,
        paymentMethod: data.paymentMethod,
        paymentDate: data.paymentDate,
        transactionReference: refClean,
        verificationStatus: isOnlineLearnerSubmission
          ? ('Pending Verification' as const)
          : ('Verified' as const),
        recordedByUserId: req.user!.id,
        notes: data.notes,
        createdAt: new Date().toISOString(),
      };
      db.payments.unshift(payment);
      recomputeInvoice(inv, db.payments, db.refunds);
      inv.updatedAt = new Date().toISOString();

      const lp = db.learnerProfiles.find((l) => l.id === inv.learnerId);
      if (lp) {
        pushNotification(
          db,
          lp.userId,
          payment.verificationStatus === 'Verified' ? 'Payment received' : 'Online payment submitted for verification',
          `₹${payment.amount.toLocaleString('en-IN')} recorded against ${inv.invoiceNumber} (${payment.paymentMethod}).`,
          'payment_received',
          { relatedEntityType: 'invoice', relatedEntityId: inv.id, queueEmail: true }
        );
      }
      addAuditLog(db, req.user!, 'PAYMENT_RECORDED', 'payment', payment.id, null, {
        invoiceNumber: inv.invoiceNumber,
        amount: payment.amount,
        schoolPortion: payment.schoolPortion,
        governmentPortion: payment.governmentPortion,
        method: payment.paymentMethod,
        verificationStatus: payment.verificationStatus,
      });
      return { status: 201, payment, invoice: inv };
    });
    if ('error' in out) {
      res.status(out.status).json({ error: out.error });
      return;
    }
    res.status(201).json(out);
  } catch (err) {
    if (handleZodError(res, err)) return;
    res.status(500).json({ error: 'Unable to record payment.' });
  }
});

// Verify a pending online payment (Owner / Staff)
learningFinanceRouter.post('/payments/:id/verify', requireAuth, requireRole('OWNER', 'STAFF'), async (req: AuthedRequest, res) => {
  const out = await withTransaction((db) => {
    const p = db.payments.find((x) => x.id === req.params.id);
    if (!p) return { notFound: true as const };
    p.verificationStatus = 'Verified';
    const inv = db.invoices.find((i) => i.id === p.invoiceId);
    if (inv) recomputeInvoice(inv, db.payments, db.refunds);
    addAuditLog(db, req.user!, 'PAYMENT_VERIFIED', 'payment', p.id, null, { amount: p.amount });
    return { payment: p, invoice: inv };
  });
  if ('notFound' in out) {
    res.status(404).json({ error: 'Payment not found.' });
    return;
  }
  res.json(out);
});

// Refunds (Staff can request; ONLY OWNER can approve/reject!)
learningFinanceRouter.get('/refunds', requireAuth, requireRole('OWNER', 'STAFF'), (_req, res) => {
  const db = getDb();
  res.json(
    db.refunds.map((r) => ({
      ...r,
      invoiceNumber: db.invoices.find((i) => i.id === r.invoiceId)?.invoiceNumber || 'N/A',
      learnerName: (() => {
        const lp = db.learnerProfiles.find((l) => l.id === r.learnerId);
        return lp ? db.users.find((u) => u.id === lp.userId)?.fullName : 'Unknown';
      })(),
    }))
  );
});

learningFinanceRouter.post('/refunds', requireAuth, requireRole('OWNER', 'STAFF'), async (req: AuthedRequest, res) => {
  const schema = z.object({
    paymentId: z.string().min(1),
    amount: z.number().positive(),
    reason: z.string().min(3).max(400),
  });
  try {
    const data = schema.parse(req.body);
    const out = await withTransaction((db) => {
      const p = db.payments.find((x) => x.id === data.paymentId);
      if (!p) return { status: 404, error: 'Payment not found.' };
      if (data.amount > p.amount) {
        return { status: 400, error: 'Refund amount cannot exceed the payment amount.' };
      }
      const isOwner = req.user!.role === 'OWNER';
      const now = new Date().toISOString();
      const refund = {
        id: `ref-${crypto.randomUUID()}`,
        paymentId: p.id,
        invoiceId: p.invoiceId,
        learnerId: p.learnerId,
        amount: data.amount,
        reason: data.reason.trim(),
        status: isOwner ? ('Approved' as const) : ('Requested' as const),
        requestedByUserId: req.user!.id,
        approvedByUserId: isOwner ? req.user!.id : undefined,
        approvedAt: isOwner ? now : undefined,
        createdAt: now,
      };
      db.refunds.unshift(refund);
      const inv = db.invoices.find((i) => i.id === p.invoiceId);
      if (inv && isOwner) recomputeInvoice(inv, db.payments, db.refunds);
      if (!isOwner) {
        notifyRole(db, ['OWNER'], 'Refund approval requested', `₹${refund.amount} refund requested by ${req.user!.fullName}.`, 'refund_requested', {
          relatedEntityType: 'refund',
          relatedEntityId: refund.id,
        });
      }
      addAuditLog(db, req.user!, isOwner ? 'REFUND_APPROVED' : 'REFUND_REQUESTED', 'refund', refund.id, null, {
        amount: refund.amount,
        reason: refund.reason,
      });
      return { status: 201, refund };
    });
    if ('error' in out) {
      res.status(out.status).json({ error: out.error });
      return;
    }
    res.status(201).json(out.refund);
  } catch (err) {
    if (handleZodError(res, err)) return;
    res.status(500).json({ error: 'Unable to submit refund.' });
  }
});

learningFinanceRouter.post('/refunds/:id/decide', requireAuth, requireRole('OWNER'), async (req: AuthedRequest, res) => {
  const schema = z.object({
    decision: z.enum(['Approved', 'Rejected']),
    decisionNote: z.string().max(400).optional(),
  });
  try {
    const data = schema.parse(req.body);
    const out = await withTransaction((db) => {
      const r = db.refunds.find((x) => x.id === req.params.id);
      if (!r) return { notFound: true as const };
      r.status = data.decision;
      r.approvedByUserId = req.user!.id;
      r.approvedAt = new Date().toISOString();
      r.decisionNote = data.decisionNote;
      const inv = db.invoices.find((i) => i.id === r.invoiceId);
      if (inv) recomputeInvoice(inv, db.payments, db.refunds);
      addAuditLog(db, req.user!, `REFUND_${data.decision.toUpperCase()}`, 'refund', r.id, null, data);
      return { refund: r };
    });
    if ('notFound' in out) {
      res.status(404).json({ error: 'Refund not found.' });
      return;
    }
    res.json(out.refund);
  } catch (err) {
    if (handleZodError(res, err)) return;
    res.status(500).json({ error: 'Unable to process refund decision.' });
  }
});

// --- MODULE 11: INSTRUCTOR COMPENSATION (OWNER AUTHORIZES) ---
learningFinanceRouter.get('/payouts', requireAuth, requireRole('OWNER', 'INSTRUCTOR'), (req: AuthedRequest, res) => {
  const db = getDb();
  const items =
    req.user!.role === 'INSTRUCTOR'
      ? db.instructorPayouts.filter((p) => p.instructorId === req.user!.id)
      : db.instructorPayouts;
  res.json(
    items.map((p) => ({
      ...p,
      instructorName: db.users.find((u) => u.id === p.instructorId)?.fullName || 'Unknown',
    }))
  );
});

learningFinanceRouter.post('/payouts/calculate', requireAuth, requireRole('OWNER'), async (req: AuthedRequest, res) => {
  const schema = z.object({
    instructorId: z.string().min(1),
    periodStart: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    periodEnd: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    adjustmentAmount: z.number().default(0),
    adjustmentNote: z.string().max(300).optional(),
  });
  try {
    const data = schema.parse(req.body);
    const out = await withTransaction((db) => {
      const inst = db.users.find((u) => u.id === data.instructorId && u.role === 'INSTRUCTOR');
      if (!inst) return { notFound: true as const };
      const completedMinutes = db.lessonRecords
        .filter(
          (r) =>
            r.instructorId === inst.id &&
            r.attendance !== 'Absent' &&
            r.date >= data.periodStart &&
            r.date <= data.periodEnd
        )
        .reduce((sum, r) => sum + r.durationMinutes, 0);
      const completedHours = Math.round((completedMinutes / 60) * 100) / 100;
      const hourlyRate = inst.hourlyRate || 0;
      const grossAmount = Math.round(completedHours * hourlyRate * 100) / 100;
      const netAmount = Math.max(0, Math.round((grossAmount + data.adjustmentAmount) * 100) / 100);
      const payout = {
        id: `payinst-${crypto.randomUUID()}`,
        instructorId: inst.id,
        periodStart: data.periodStart,
        periodEnd: data.periodEnd,
        completedHours,
        hourlyRate,
        grossAmount,
        adjustmentAmount: data.adjustmentAmount,
        adjustmentNote: data.adjustmentNote,
        netAmount,
        status: 'Draft' as const,
        createdAt: new Date().toISOString(),
      };
      db.instructorPayouts.unshift(payout);
      addAuditLog(db, req.user!, 'PAYOUT_CALCULATED', 'payout', payout.id, null, {
        instructorId: inst.id,
        completedHours,
        netAmount,
      });
      return { payout };
    });
    if ('notFound' in out) {
      res.status(404).json({ error: 'Instructor not found.' });
      return;
    }
    res.status(201).json(out.payout);
  } catch (err) {
    if (handleZodError(res, err)) return;
    res.status(500).json({ error: 'Unable to calculate payout.' });
  }
});

learningFinanceRouter.post('/payouts/:id/authorize', requireAuth, requireRole('OWNER'), async (req: AuthedRequest, res) => {
  const schema = z.object({
    markPaid: z.boolean().default(false),
    reference: z.string().max(120).optional(),
  });
  try {
    const data = schema.parse(req.body);
    const out = await withTransaction((db) => {
      const p = db.instructorPayouts.find((x) => x.id === req.params.id);
      if (!p) return { notFound: true as const };
      p.status = data.markPaid ? 'Paid' : 'Authorized';
      p.authorizedByUserId = req.user!.id;
      if (data.markPaid) {
        p.paymentDate = new Date().toISOString().slice(0, 10);
        p.reference = data.reference || `PO-${Date.now()}`;
      }
      pushNotification(db, p.instructorId, `Payout ${p.status}`, `₹${p.netAmount.toLocaleString('en-IN')} for ${p.periodStart} to ${p.periodEnd} is ${p.status.toLowerCase()}.`, 'payout_updated', {
        relatedEntityType: 'payout',
        relatedEntityId: p.id,
      });
      addAuditLog(db, req.user!, `PAYOUT_${p.status.toUpperCase()}`, 'payout', p.id, null, { netAmount: p.netAmount });
      return { payout: p };
    });
    if ('notFound' in out) {
      res.status(404).json({ error: 'Payout not found.' });
      return;
    }
    res.json(out.payout);
  } catch (err) {
    if (handleZodError(res, err)) return;
    res.status(500).json({ error: 'Unable to authorize payout.' });
  }
});

// --- MODULE 13: NOTIFICATIONS ---
learningFinanceRouter.get('/notifications', requireAuth, (req: AuthedRequest, res) => {
  const db = getDb();
  const mine = db.notifications.filter((n) => n.userId === req.user!.id && n.channel === 'in_app');
  res.json(mine.slice(0, 100));
});

learningFinanceRouter.post('/notifications/:id/read', requireAuth, async (req: AuthedRequest, res) => {
  await withTransaction((db) => {
    const n = db.notifications.find((x) => x.id === req.params.id && x.userId === req.user!.id);
    if (n) n.isRead = true;
  });
  res.json({ ok: true });
});

learningFinanceRouter.post('/notifications/read-all', requireAuth, async (req: AuthedRequest, res) => {
  await withTransaction((db) => {
    for (const n of db.notifications) {
      if (n.userId === req.user!.id) n.isRead = true;
    }
  });
  res.json({ ok: true });
});

// --- MODULE 14: SUPPORT TICKETS ---
learningFinanceRouter.get('/tickets', requireAuth, (req: AuthedRequest, res) => {
  const db = getDb();
  let items = db.supportTickets;
  if (req.user!.role === 'LEARNER' || req.user!.role === 'INSTRUCTOR') {
    items = items.filter((t) => t.userId === req.user!.id);
  }
  res.json(
    items.map((t) => ({
      ...t,
      submittedByName: db.users.find((u) => u.id === t.userId)?.fullName || 'Unknown',
      assignedStaffName: t.assignedStaffId
        ? db.users.find((u) => u.id === t.assignedStaffId)?.fullName
        : undefined,
    }))
  );
});

learningFinanceRouter.post('/tickets', requireAuth, async (req: AuthedRequest, res) => {
  const schema = z.object({
    subject: z.string().min(3).max(160),
    category: z.enum(['Scheduling', 'Instructor', 'Vehicle', 'Billing', 'RTO & Documents', 'Other']),
    description: z.string().min(5).max(1200),
  });
  try {
    const data = schema.parse(req.body);
    const created = await withTransaction((db) => {
      const lp = getLearnerProfileForUser(req.user!.id);
      const now = new Date().toISOString();
      const ticket = {
        id: `tkt-${crypto.randomUUID()}`,
        ticketNumber: nextTicketNumber(db),
        learnerId: lp?.id,
        userId: req.user!.id,
        ...data,
        status: 'Open' as const,
        createdAt: now,
        updatedAt: now,
      };
      db.supportTickets.unshift(ticket);
      notifyRole(db, ['OWNER', 'STAFF'], `New ticket ${ticket.ticketNumber}`, ticket.subject, 'ticket_opened', {
        relatedEntityType: 'ticket',
        relatedEntityId: ticket.id,
      });
      addAuditLog(db, req.user!, 'TICKET_CREATED', 'ticket', ticket.id, null, { ticketNumber: ticket.ticketNumber });
      return ticket;
    });
    res.status(201).json(created);
  } catch (err) {
    if (handleZodError(res, err)) return;
    res.status(500).json({ error: 'Unable to submit ticket.' });
  }
});

learningFinanceRouter.patch('/tickets/:id', requireAuth, requireRole('OWNER', 'STAFF'), async (req: AuthedRequest, res) => {
  const schema = z.object({
    status: z.enum(['Open', 'In Progress', 'Resolved', 'Closed']).optional(),
    assignedStaffId: z.string().optional(),
    resolutionNotes: z.string().max(800).optional(),
  });
  try {
    const data = schema.parse(req.body);
    const out = await withTransaction((db) => {
      const t = db.supportTickets.find((x) => x.id === req.params.id);
      if (!t) return { notFound: true as const };
      if (data.status) t.status = data.status;
      if (data.assignedStaffId !== undefined) t.assignedStaffId = data.assignedStaffId || undefined;
      if (data.resolutionNotes !== undefined) t.resolutionNotes = data.resolutionNotes;
      t.updatedAt = new Date().toISOString();
      pushNotification(
        db,
        t.userId,
        `Ticket ${t.ticketNumber} updated: ${t.status}`,
        t.resolutionNotes || 'Our support team updated your request.',
        'ticket_updated',
        { relatedEntityType: 'ticket', relatedEntityId: t.id }
      );
      addAuditLog(db, req.user!, 'TICKET_UPDATED', 'ticket', t.id, null, { status: t.status });
      return { ticket: t };
    });
    if ('notFound' in out) {
      res.status(404).json({ error: 'Ticket not found.' });
      return;
    }
    res.json(out.ticket);
  } catch (err) {
    if (handleZodError(res, err)) return;
    res.status(500).json({ error: 'Unable to update ticket.' });
  }
});

// --- MODULE 15: COMPLIANCE (OWNER & STAFF ONLY — NO AUTO EMAILS) ---
learningFinanceRouter.get('/compliance', requireAuth, requireRole('OWNER', 'STAFF'), (_req, res) => {
  const db = getDb();
  const today = new Date().toISOString().slice(0, 10);
  const warnLimit = new Date();
  warnLimit.setDate(warnLimit.getDate() + db.settings.expiryWarningDays);
  const warnStr = warnLimit.toISOString().slice(0, 10);

  const synthetic: Array<{
    id: string;
    category: string;
    title: string;
    referenceNumber: string;
    expiryDate: string;
    alertState: 'Overdue' | 'Upcoming' | 'Valid';
    source: string;
  }> = [];

  const classify = (d: string): 'Overdue' | 'Upcoming' | 'Valid' => {
    if (d < today) return 'Overdue';
    if (d <= warnStr) return 'Upcoming';
    return 'Valid';
  };

  for (const v of db.vehicles) {
    synthetic.push(
      { id: `veh-ins-${v.id}`, category: 'Vehicle Insurance', title: `${v.registrationNumber} Insurance`, referenceNumber: v.registrationNumber, expiryDate: v.insuranceExpiry, alertState: classify(v.insuranceExpiry), source: 'Fleet' },
      { id: `veh-puc-${v.id}`, category: 'PUC', title: `${v.registrationNumber} PUC`, referenceNumber: v.registrationNumber, expiryDate: v.pucExpiry, alertState: classify(v.pucExpiry), source: 'Fleet' },
      { id: `veh-fit-${v.id}`, category: 'Fitness', title: `${v.registrationNumber} Fitness`, referenceNumber: v.registrationNumber, expiryDate: v.fitnessExpiry, alertState: classify(v.fitnessExpiry), source: 'Fleet' }
    );
  }
  for (const r of db.rtoApplications) {
    if (r.llExpiryDate) {
      const lp = db.learnerProfiles.find((l) => l.id === r.learnerId);
      const u = lp ? db.users.find((x) => x.id === lp.userId) : undefined;
      synthetic.push({
        id: `ll-exp-${r.id}`,
        category: 'LL',
        title: `${u?.fullName || 'Learner'} Learner Licence`,
        referenceNumber: r.llNumber || 'LL',
        expiryDate: r.llExpiryDate,
        alertState: classify(r.llExpiryDate),
        source: 'RTO',
      });
    }
  }
  for (const c of db.complianceRecords) {
    synthetic.push({
      id: c.id,
      category: c.category,
      title: c.title,
      referenceNumber: c.referenceNumber || '',
      expiryDate: c.expiryDate,
      alertState: classify(c.expiryDate),
      source: 'Manual',
    });
  }
  res.json(synthetic.sort((a, b) => a.expiryDate.localeCompare(b.expiryDate)));
});

learningFinanceRouter.post('/compliance', requireAuth, requireRole('OWNER', 'STAFF'), async (req: AuthedRequest, res) => {
  const schema = z.object({
    category: z.enum([
      'School Document',
      'Vehicle Insurance',
      'PUC',
      'Fitness',
      'Instructor Qualification',
      'Learner Identity',
      'Address Proof',
      'LL',
      'RTO',
    ]),
    title: z.string().min(2).max(160),
    referenceNumber: z.string().max(80).optional(),
    expiryDate: z.string().min(4),
    notes: z.string().max(400).optional(),
  });
  try {
    const data = schema.parse(req.body);
    const created = await withTransaction((db) => {
      const rec = {
        id: `cmp-${crypto.randomUUID()}`,
        ...data,
        createdAt: new Date().toISOString(),
      };
      db.complianceRecords.unshift(rec);
      addAuditLog(db, req.user!, 'COMPLIANCE_RECORD_CREATED', 'compliance', rec.id, null, { title: rec.title, expiryDate: rec.expiryDate });
      return rec;
    });
    res.status(201).json(created);
  } catch (err) {
    if (handleZodError(res, err)) return;
    res.status(500).json({ error: 'Unable to create compliance record.' });
  }
});

// --- MODULE 12: COMPLETE REPORTS & ANALYTICS (OWNER ONLY!) ---
learningFinanceRouter.get('/reports/analytics', requireAuth, requireRole('OWNER'), (req, res) => {
  const db = getDb();
  const from = String(req.query.from || '2000-01-01');
  const to = String(req.query.to || '2099-12-31');

  const verifiedPayments = db.payments.filter(
    (p) => p.verificationStatus === 'Verified' && p.paymentDate >= from && p.paymentDate <= to
  );
  // Strictly separate school revenue vs pass-through government/RTO fees!
  const schoolRevenueTotal = verifiedPayments.reduce((s, p) => s + p.schoolPortion, 0);
  const governmentFeesCollected = verifiedPayments.reduce((s, p) => s + p.governmentPortion, 0);
  const totalRefunded = db.refunds
    .filter((r) => r.status === 'Approved')
    .reduce((s, r) => s + r.amount, 0);

  const revenueByDateMap = new Map<string, { date: string; schoolRevenue: number; governmentFees: number }>();
  for (const p of verifiedPayments) {
    const cur = revenueByDateMap.get(p.paymentDate) || { date: p.paymentDate, schoolRevenue: 0, governmentFees: 0 };
    cur.schoolRevenue += p.schoolPortion;
    cur.governmentFees += p.governmentPortion;
    revenueByDateMap.set(p.paymentDate, cur);
  }

  const paymentMethodMap = new Map<string, number>();
  for (const p of verifiedPayments) {
    paymentMethodMap.set(p.paymentMethod, (paymentMethodMap.get(p.paymentMethod) || 0) + p.amount);
  }

  const revenueByCourseMap = new Map<string, number>();
  for (const p of verifiedPayments) {
    const inv = db.invoices.find((i) => i.id === p.invoiceId);
    const enr = inv?.enrollmentId ? db.enrollments.find((e) => e.id === inv.enrollmentId) : undefined;
    const course = enr ? db.courses.find((c) => c.id === enr.courseId) : undefined;
    const name = course?.name || 'General / Other';
    revenueByCourseMap.set(name, (revenueByCourseMap.get(name) || 0) + p.schoolPortion);
  }

  const maintenanceFiltered = db.vehicleMaintenance.filter((m) => m.date >= from && m.date <= to);
  const fuelExpenses = maintenanceFiltered.filter((m) => m.type === 'Fuel').reduce((s, m) => s + m.cost, 0);
  const maintenanceExpenses = maintenanceFiltered.filter((m) => m.type !== 'Fuel').reduce((s, m) => s + m.cost, 0);

  const rtoTested = db.rtoApplications.filter((r) => r.result === 'Pass' || r.result === 'Fail');
  const firstAttemptPassed = rtoTested.filter((r) => r.result === 'Pass' && r.attemptNumber === 1).length;
  const firstAttemptPassRate = rtoTested.length > 0 ? Math.round((firstAttemptPassed / rtoTested.length) * 100) : 0;

  const convertedEnquiries = db.enquiries.filter((e) => e.status === 'Converted to Enrollment').length;
  const enquiryConversionRate =
    db.enquiries.length > 0 ? Math.round((convertedEnquiries / db.enquiries.length) * 100) : 0;

  const completedEnrollments = db.enrollments.filter((e) => e.status === 'Completed').length;
  const completionRate =
    db.enrollments.length > 0 ? Math.round((completedEnrollments / db.enrollments.length) * 100) : 0;

  const instructorHours = db.users
    .filter((u) => u.role === 'INSTRUCTOR')
    .map((inst) => {
      const mins = db.lessonRecords
        .filter((r) => r.instructorId === inst.id && r.attendance !== 'Absent' && r.date >= from && r.date <= to)
        .reduce((s, r) => s + r.durationMinutes, 0);
      const payoutTotal = db.instructorPayouts
        .filter((p) => p.instructorId === inst.id)
        .reduce((s, p) => s + p.netAmount, 0);
      return {
        instructorName: inst.fullName,
        hours: Math.round((mins / 60) * 100) / 100,
        hourlyRate: inst.hourlyRate || 0,
        payouts: payoutTotal,
      };
    });

  res.json({
    range: { from, to },
    summary: {
      schoolRevenueTotal,
      governmentFeesCollected,
      totalRefunded,
      netSchoolRevenue: Math.max(0, schoolRevenueTotal - totalRefunded),
      outstandingFees: db.invoices.reduce((s, i) => s + i.outstandingBalance, 0),
      totalEnquiries: db.enquiries.length,
      convertedEnquiries,
      enquiryConversionRate,
      totalEnrollments: db.enrollments.length,
      completedEnrollments,
      completionRate,
      firstAttemptPassRate,
      fuelExpenses,
      maintenanceExpenses,
      totalVehicleExpenses: fuelExpenses + maintenanceExpenses,
      totalPayoutsAuthorized: db.instructorPayouts
        .filter((p) => p.status === 'Authorized' || p.status === 'Paid')
        .reduce((s, p) => s + p.netAmount, 0),
    },
    revenueByDate: Array.from(revenueByDateMap.values()).sort((a, b) => a.date.localeCompare(b.date)),
    revenueByCourse: Array.from(revenueByCourseMap.entries()).map(([course, amount]) => ({ course, amount })),
    paymentMethods: Array.from(paymentMethodMap.entries()).map(([method, amount]) => ({ method, amount })),
    instructorHours,
  });
});

// --- MODULE 20: ROLE-SPECIFIC DASHBOARDS ---
learningFinanceRouter.get('/dashboard', requireAuth, (req: AuthedRequest, res) => {
  const db = getDb();
  const today = new Date().toISOString().slice(0, 10);
  const warnDate = new Date();
  warnDate.setDate(warnDate.getDate() + db.settings.expiryWarningDays);
  const warnStr = warnDate.toISOString().slice(0, 10);

  const countExpiryAlerts = () => {
    let n = 0;
    for (const v of db.vehicles) {
      if (v.insuranceExpiry <= warnStr) n++;
      if (v.pucExpiry <= warnStr) n++;
      if (v.fitnessExpiry <= warnStr) n++;
    }
    for (const c of db.complianceRecords) {
      if (c.expiryDate <= warnStr) n++;
    }
    return n;
  };

  if (req.user!.role === 'OWNER') {
    const schoolRevenue = db.payments
      .filter((p) => p.verificationStatus === 'Verified')
      .reduce((s, p) => s + p.schoolPortion, 0);
    const vehicleExpenses = db.vehicleMaintenance.reduce((s, m) => s + m.cost, 0);
    res.json({
      role: 'OWNER',
      metrics: {
        totalLearners: db.learnerProfiles.length,
        totalEnquiries: db.enquiries.length,
        activeEnrollments: db.enrollments.filter((e) => e.status === 'Active').length,
        totalBookings: db.bookings.length,
        pendingBookings: db.bookings.filter((b) => b.status === 'Pending' || b.status === 'Reschedule Requested').length,
        instructors: db.users.filter((u) => u.role === 'INSTRUCTOR' && u.isActive).length,
        vehicles: db.vehicles.length,
        schoolRevenue,
        vehicleExpenses,
        outstandingFees: db.invoices.reduce((s, i) => s + i.outstandingBalance, 0),
        upcomingRtoTests: db.rtoApplications.filter((r) => r.applicationStatus === 'Test Scheduled').length,
        expiryAlerts: countExpiryAlerts(),
        openComplaints: db.supportTickets.filter((t) => t.status === 'Open' || t.status === 'In Progress').length,
      },
      todayBookings: db.bookings.filter((b) => b.date === today).slice(0, 8),
      pendingRegistrations: db.learnerProfiles.filter((l) => l.registrationStatus === 'Pending').length,
      pendingRefunds: db.refunds.filter((r) => r.status === 'Requested').length,
    });
    return;
  }

  if (req.user!.role === 'STAFF') {
    res.json({
      role: 'STAFF',
      metrics: {
        newEnquiries: db.enquiries.filter((e) => e.status === 'New').length,
        pendingRegistrations: db.learnerProfiles.filter((l) => l.registrationStatus === 'Pending').length,
        bookingRequests: db.bookings.filter((b) => b.status === 'Pending' || b.status === 'Reschedule Requested').length,
        todaySchedules: db.bookings.filter((b) => b.date === today && b.status === 'Confirmed').length,
        todayCollections: db.payments
          .filter((p) => p.paymentDate === today && p.verificationStatus === 'Verified')
          .reduce((s, p) => s + p.amount, 0),
        pendingDocs: db.documents.filter((d) => d.verificationStatus === 'Pending').length,
        rtoTasks: db.rtoApplications.filter((r) => r.applicationStatus !== 'Passed').length,
        overdueFollowUps: db.enquiries.filter(
          (e) =>
            e.followUpDate &&
            e.followUpDate < today &&
            e.status !== 'Converted to Enrollment' &&
            e.status !== 'Lost / Not Interested'
        ).length,
        openComplaints: db.supportTickets.filter((t) => t.status === 'Open' || t.status === 'In Progress').length,
        expiryAlerts: countExpiryAlerts(),
      },
    });
    return;
  }

  if (req.user!.role === 'INSTRUCTOR') {
    const myBookings = db.bookings.filter((b) => b.instructorId === req.user!.id);
    const pendingRecords = myBookings.filter(
      (b) => b.status === 'Confirmed' && !db.lessonRecords.some((r) => r.bookingId === b.id)
    ).length;
    res.json({
      role: 'INSTRUCTOR',
      metrics: {
        todayLessons: myBookings.filter((b) => b.date === today && b.status === 'Confirmed').length,
        upcomingLessons: myBookings.filter((b) => b.date > today && b.status === 'Confirmed').length,
        assignedLearners: new Set(myBookings.map((b) => b.learnerId)).size,
        pendingLessonRecords: pendingRecords,
        upcomingRtoTests: db.rtoApplications.filter((r) => r.assignedInstructorId === req.user!.id && r.applicationStatus === 'Test Scheduled').length,
        completedRecords: db.lessonRecords.filter((r) => r.instructorId === req.user!.id).length,
      },
      todaySchedule: myBookings
        .filter((b) => b.date === today)
        .map((b) => {
          const lp = db.learnerProfiles.find((l) => l.id === b.learnerId);
          return {
            ...b,
            learnerName: lp ? db.users.find((u) => u.id === lp.userId)?.fullName : 'Unknown',
            vehicleRegistration: db.vehicles.find((v) => v.id === b.vehicleId)?.registrationNumber || 'N/A',
          };
        }),
    });
    return;
  }

  // LEARNER / PARENT
  const lp = getLearnerProfileForUser(req.user!.id);
  if (!lp) {
    res.json({ role: 'LEARNER', metrics: {}, profile: null });
    return;
  }
  const myEnrollments = db.enrollments.filter((e) => e.learnerId === lp.id);
  const myBookings = db.bookings.filter((b) => b.learnerId === lp.id);
  const myInvoices = db.invoices.filter((i) => i.learnerId === lp.id);
  const myAttempts = db.practiceAttempts.filter((a) => a.userId === req.user!.id);
  const myRto = db.rtoApplications.find((r) => r.learnerId === lp.id) || null;
  res.json({
    role: 'LEARNER',
    profile: lp,
    metrics: {
      enrolledCourses: myEnrollments.length,
      completedLessons: myEnrollments.reduce((s, e) => s + e.completedLessons, 0),
      remainingLessons: myEnrollments.reduce((s, e) => s + e.remainingLessons, 0),
      upcomingBookings: myBookings.filter((b) => b.status === 'Confirmed' && b.date >= today).length,
      theorySessions: db.theorySimSessions.filter((s) => s.learnerIds.includes(lp.id)).length,
      practiceAttempts: myAttempts.length,
      bestPracticeScore: myAttempts.length > 0 ? Math.max(...myAttempts.map((a) => a.scorePercent)) : null,
      outstandingBalance: myInvoices.reduce((s, i) => s + i.outstandingBalance, 0),
      unreadNotifications: db.notifications.filter((n) => n.userId === req.user!.id && !n.isRead && n.channel === 'in_app').length,
      openTickets: db.supportTickets.filter((t) => t.userId === req.user!.id && t.status !== 'Closed').length,
    },
    rtoStatus: myRto?.applicationStatus || 'Not Started',
  });
});
