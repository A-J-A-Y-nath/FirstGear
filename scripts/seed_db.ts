#!/usr/bin/env tsx
/**
 * FirstGear Standalone Data Seeding Script
 *
 * Seeds complete, realistic [Demo] sample data across EVERY FirstGear module
 * while keeping real production/user records completely untouched.
 *
 * Usage:
 *   npm run seed
 *   npx tsx scripts/seed_db.ts --demo-password=YourLocalPassword123
 *   npx tsx scripts/seed_db.ts --reset-demo
 *   npx tsx scripts/seed_db.ts --reset-demo --demo-password=YourLocalPassword123
 *   npx tsx scripts/seed_db.ts --clear-demo
 *
 * Optional .env / environment variables:
 *   INITIAL_OWNER_EMAIL       Owner email (used only if no OWNER account exists yet)
 *   INITIAL_OWNER_NAME        Owner display name (default: "FirstGear Owner")
 *   INITIAL_OWNER_PASSWORD    Owner password (min 8 chars, required if creating OWNER)
 *   SEED_DEMO_PASSWORD        Optional password applied to [Demo] accounts for local login
 *
 * Safe by design:
 * - Never runs automatically during server startup.
 * - Refuses to run when NODE_ENV=production.
 * - Uses atomic writes via server/store.ts `withTransaction`.
 * - Every demo record is tagged `isDemo: true` and/or prefixed with `demo-`
 *   so `--clear-demo` and `--reset-demo` remove ONLY demo data.
 */
import 'dotenv/config';
import crypto from 'node:crypto';
import { hashPassword } from '../server/security.ts';
import {
  clearDemoData,
  DB_FILE,
  loadDemoData,
  nextInvoiceNumber,
  nextTicketNumber,
  withTransaction,
} from '../server/store.ts';
import type { DatabaseState, User } from '../server/types.ts';

function getArgValue(prefix: string): string | undefined {
  const match = process.argv.find((arg) => arg.startsWith(prefix));
  return match ? match.slice(prefix.length).trim() : undefined;
}

const hasFlag = (flag: string) => process.argv.includes(flag);

const plusDays = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
};
const minusDays = (n: number) => plusDays(-n);

/**
 * Removes extended demo records that `clearDemoData()` in server/store.ts
 * does not explicitly strip (fines, leaves, practice attempts, payouts,
 * notifications, refunds).
 */
function clearExtendedDemoData(db: DatabaseState): number {
  let removed = 0;
  const stripByPrefix = <T extends { id: string }>(arr: T[]): T[] => {
    const kept = arr.filter((x) => !x.id.startsWith('demo-'));
    removed += arr.length - kept.length;
    return kept;
  };
  db.vehicleFines = stripByPrefix(db.vehicleFines);
  db.instructorLeaves = stripByPrefix(db.instructorLeaves);
  db.practiceAttempts = stripByPrefix(db.practiceAttempts);
  db.instructorPayouts = stripByPrefix(db.instructorPayouts);
  db.refunds = stripByPrefix(db.refunds);
  db.notifications = stripByPrefix(db.notifications);
  db.vehicleMaintenance = stripByPrefix(db.vehicleMaintenance);
  db.supportTickets = stripByPrefix(db.supportTickets);
  db.complianceRecords = stripByPrefix(db.complianceRecords);
  db.enquiries = stripByPrefix(db.enquiries);
  db.enrollments = stripByPrefix(db.enrollments);
  db.bookings = stripByPrefix(db.bookings);
  db.lessonRecords = stripByPrefix(db.lessonRecords);
  db.theorySimSessions = stripByPrefix(db.theorySimSessions);
  db.rtoApplications = stripByPrefix(db.rtoApplications);
  db.invoices = stripByPrefix(db.invoices);
  db.payments = stripByPrefix(db.payments);
  db.vehicles = stripByPrefix(db.vehicles);
  db.learnerProfiles = stripByPrefix(db.learnerProfiles);
  db.users = stripByPrefix(db.users);
  return removed;
}

/**
 * Supplements `loadDemoData()` with realistic records across every remaining
 * module (fines, leaves, breakdowns, extra enquiries/bookings/lessons,
 * practice test attempt, payout, notifications, compliance alerts, tickets).
 * Idempotent: skips any item whose `demo-*` ID already exists.
 */
function seedExtendedDemoData(db: DatabaseState, owner: User, demoPasswordHash: string): number {
  const now = new Date().toISOString();
  const today = plusDays(0);
  let added = 0;

  const ensure = <T extends { id: string }>(arr: T[], item: T) => {
    if (!arr.some((x) => x.id === item.id)) {
      arr.push(item);
      added++;
    }
  };

  // Extra learner (Refresher course) & extra vehicle (Scooter with expiring insurance)
  ensure(db.users, {
    id: 'demo-lrn-user-3',
    email: 'meera.refresher@demo.firstgear.local',
    fullName: 'Meera Deshmukh [Demo Learner]',
    phone: '+91 98000 22003',
    passwordHash: demoPasswordHash,
    role: 'LEARNER',
    isActive: true,
    isDemo: true,
    createdAt: minusDays(20),
    updatedAt: now,
  });

  ensure(db.learnerProfiles, {
    id: 'demo-lrn-3',
    userId: 'demo-lrn-user-3',
    dob: '1994-06-18',
    address: '8 Baner Road, Near Balewadi High Street, Pune',
    emergencyContactName: 'Siddharth Deshmukh',
    emergencyContactPhone: '+91 98000 22077',
    registrationStatus: 'Approved',
    reviewedByUserId: 'demo-staff-1',
    reviewedAt: minusDays(19),
    eligibilityApproved: true,
    agreementAcceptedAt: minusDays(19),
    agreementVersion: 'v1.0',
    preferredVehicle: 'CAR',
    preferredTiming: 'Evening (17:00–19:00)',
    pickupLocation: 'Baner Road Main Circle',
    assignedStaffId: 'demo-staff-1',
    isDemo: true,
    createdAt: minusDays(20),
    updatedAt: now,
  });

  ensure(db.vehicles, {
    id: 'demo-veh-3',
    registrationNumber: 'MH-12-FG-7707',
    category: 'CAR',
    make: 'Hyundai',
    model: 'Grand i10 Dual-Control',
    year: 2023,
    fuelType: 'CNG',
    insuranceExpiry: plusDays(12),
    pucExpiry: plusDays(40),
    fitnessExpiry: plusDays(220),
    odometerKm: 31450,
    status: 'Maintenance',
    activeIssueId: 'demo-mnt-2',
    isDemo: true,
    createdAt: minusDays(90),
    updatedAt: now,
  });

  ensure(db.vehicles, {
    id: 'demo-veh-4',
    registrationNumber: 'MH-12-FG-3044',
    category: 'TWO_WHEELER',
    make: 'TVS',
    model: 'Jupiter 125',
    year: 2024,
    fuelType: 'Petrol',
    insuranceExpiry: plusDays(7),
    pucExpiry: plusDays(90),
    fitnessExpiry: plusDays(380),
    odometerKm: 4820,
    status: 'Available',
    isDemo: true,
    createdAt: minusDays(60),
    updatedAt: now,
  });

  // Maintenance / Breakdown log ("Car 7 won't start!")
  ensure(db.vehicleMaintenance, {
    id: 'demo-mnt-2',
    vehicleId: 'demo-veh-3',
    type: 'Breakdown',
    title: 'Battery failure — Car 7 will not start',
    description: 'Starter cranking weak at 6:15 AM pickup; vehicle moved to garage for battery replacement.',
    cost: 4200,
    odometerKm: 31450,
    date: today,
    status: 'Open',
    reportedByUserId: 'demo-inst-1',
    isDemo: true,
    createdAt: now,
  });

  // Traffic fine traced to instructor assignment
  ensure(db.vehicleFines, {
    id: 'demo-fine-1',
    vehicleId: 'demo-veh-1',
    fineReference: 'MH12-CHALLAN-90821',
    date: minusDays(5),
    reason: 'Signal jump at FC Road junction',
    amount: 1000,
    assignmentRef: 'demo-bkg-1',
    responsibleInstructorId: 'demo-inst-1',
    paymentStatus: 'Unpaid',
    notes: 'Verify dash/booking timing with assigned instructor before settlement.',
    createdAt: minusDays(3),
  });

  // Instructor leave record
  ensure(db.instructorLeaves, {
    id: 'demo-leave-1',
    instructorId: 'demo-inst-2',
    date: plusDays(3),
    startTime: '12:00',
    endTime: '16:00',
    reason: 'Personal appointment',
    status: 'Approved',
    createdAt: now,
  });

  // Extra enquiries across CRM statuses (including overdue follow-up & trial completed)
  ensure(db.enquiries, {
    id: 'demo-enq-3',
    name: 'Kabir Patil [Demo]',
    phone: '+91 98000 33003',
    email: 'kabir.patil@demo.firstgear.local',
    dob: '2005-02-10',
    preferredVehicle: 'CAR',
    courseId: 'course-car-learner',
    llStatus: 'None',
    preferredTiming: 'Evening',
    pickupLocation: 'Kothrud Depot',
    source: 'WhatsApp',
    notes: 'Requested woman instructor if available; nervous about hill start.',
    assignedStaffId: 'demo-staff-1',
    status: 'Contacted',
    followUpDate: minusDays(1),
    followUpRemark: 'Share evening slot availability and fee breakdown.',
    history: [
      { at: minusDays(2), byUserId: 'demo-staff-1', byName: 'Priya Nair [Demo Staff]', note: 'WhatsApp inquiry received.' },
      { at: minusDays(1), byUserId: 'demo-staff-1', byName: 'Priya Nair [Demo Staff]', note: 'Called; asked to follow up next day.' },
    ],
    isDemo: true,
    createdAt: minusDays(2),
    updatedAt: minusDays(1),
  });

  ensure(db.enquiries, {
    id: 'demo-enq-4',
    name: 'Neha Gokhale [Demo]',
    phone: '+91 98000 33004',
    email: 'neha.gokhale@demo.firstgear.local',
    dob: '1997-09-25',
    preferredVehicle: 'CAR',
    courseId: 'course-car-licence',
    llStatus: 'Active',
    preferredTiming: 'Morning',
    pickupLocation: 'Aundh ITI Road',
    source: 'Phone',
    notes: 'Completed trial drive with great feedback; ready to enroll.',
    assignedStaffId: 'demo-staff-1',
    status: 'Trial Completed',
    followUpDate: today,
    followUpRemark: 'Send enrollment & payment link.',
    history: [
      { at: minusDays(4), byUserId: 'demo-staff-1', byName: 'Priya Nair [Demo Staff]', note: 'Phone inquiry logged.' },
      { at: minusDays(1), byUserId: 'demo-inst-2', byName: 'Kavitha Rao [Demo Instructor]', note: 'Trial completed — comfortable with steering and braking.' },
    ],
    isDemo: true,
    createdAt: minusDays(4),
    updatedAt: minusDays(1),
  });

  // Refresher enrollment
  ensure(db.enrollments, {
    id: 'demo-enr-3',
    learnerId: 'demo-lrn-3',
    courseId: 'course-refresher',
    status: 'Active',
    includedLessons: 3,
    completedLessons: 1,
    remainingLessons: 2,
    extraLessons: 0,
    missedLessons: 0,
    cancelledCountedLessons: 0,
    agreementAcceptedAt: minusDays(19),
    startDate: minusDays(15),
    isDemo: true,
    createdAt: minusDays(19),
    updatedAt: now,
  });

  // Practice test attempt for demo learner 1
  const sampleQuestions = db.practiceQuestions.slice(0, 6);
  if (sampleQuestions.length > 0 && !db.practiceAttempts.some((a) => a.id === 'demo-att-1')) {
    const answers = sampleQuestions.map((q, idx) => ({
      questionId: q.id,
      selectedIndex: idx < 5 ? q.correctIndex : (q.correctIndex + 1) % q.options.length,
      isCorrect: idx < 5,
    }));
    const correctCount = answers.filter((a) => a.isCorrect).length;
    db.practiceAttempts.push({
      id: 'demo-att-1',
      learnerId: 'demo-lrn-1',
      userId: 'demo-lrn-user-1',
      startedAt: minusDays(3),
      completedAt: minusDays(3),
      durationSeconds: 185,
      totalQuestions: answers.length,
      correctCount,
      scorePercent: Math.round((correctCount / answers.length) * 100),
      answers,
    });
    added++;
  }

  // Refresher invoice & Cash payment
  if (!db.invoices.some((i) => i.id === 'demo-inv-2')) {
    db.invoices.push({
      id: 'demo-inv-2',
      invoiceNumber: nextInvoiceNumber(db),
      learnerId: 'demo-lrn-3',
      enrollmentId: 'demo-enr-3',
      issueDate: minusDays(15),
      dueDate: minusDays(10),
      lineItems: [
        { id: 'demo-li-ref-1', description: 'Refresher Course (3 × 1-hr lessons)', category: 'Refresher', amount: 2100, taxable: true },
      ],
      schoolSubtotal: 2100,
      governmentFeesTotal: 0,
      gstRate: 0,
      gstAmount: 0,
      totalAmount: 2100,
      paidAmount: 2100,
      refundedAmount: 0,
      outstandingBalance: 0,
      status: 'Paid',
      createdByUserId: 'demo-staff-1',
      isDemo: true,
      createdAt: minusDays(15),
      updatedAt: minusDays(15),
    });
    added++;
  }

  ensure(db.payments, {
    id: 'demo-pay-2',
    invoiceId: 'demo-inv-2',
    learnerId: 'demo-lrn-3',
    amount: 2100,
    schoolPortion: 2100,
    governmentPortion: 0,
    paymentMethod: 'Cash',
    paymentDate: minusDays(15),
    transactionReference: 'DEMO-CASH-REF-2026',
    verificationStatus: 'Verified',
    recordedByUserId: 'demo-staff-1',
    notes: 'Full refresher pack fee paid at front desk',
    isDemo: true,
    createdAt: minusDays(15),
  });

  // Instructor payout draft
  ensure(db.instructorPayouts, {
    id: 'demo-pay-inst-1',
    instructorId: 'demo-inst-1',
    periodStart: minusDays(30),
    periodEnd: today,
    completedHours: 18,
    hourlyRate: 350,
    grossAmount: 6300,
    adjustmentAmount: 0,
    netAmount: 6300,
    status: 'Draft',
    createdAt: now,
  });

  // Extra compliance alerts (expiring scooter insurance & car maintenance)
  ensure(db.complianceRecords, {
    id: 'demo-cmp-2',
    category: 'Vehicle Insurance',
    title: 'TVS Jupiter MH-12-FG-3044 Insurance Renewal',
    referenceNumber: 'INS-TVS-3044',
    relatedEntityType: 'vehicle',
    relatedEntityId: 'demo-veh-4',
    expiryDate: plusDays(7),
    notes: 'Due in 7 days — renew immediately.',
    createdAt: now,
  });

  // Extra support ticket
  if (!db.supportTickets.some((t) => t.id === 'demo-tkt-2')) {
    db.supportTickets.push({
      id: 'demo-tkt-2',
      ticketNumber: nextTicketNumber(db),
      learnerId: 'demo-lrn-2',
      userId: 'demo-lrn-user-2',
      subject: 'Requesting evening scooter slot next week',
      category: 'Scheduling',
      description: 'College exam ends at 3 PM next week. Can we shift bookings to 4:30 PM?',
      assignedStaffId: 'demo-staff-1',
      status: 'In Progress',
      createdAt: minusDays(1),
      updatedAt: now,
    });
    added++;
  }

  // Notification for Owner / Staff
  ensure(db.notifications, {
    id: 'demo-ntf-1',
    userId: owner.id,
    title: 'Car 7 breakdown reported',
    message: 'MH-12-FG-7707 reported battery failure at 6:15 AM and is blocked for bookings.',
    eventType: 'vehicle.breakdown',
    channel: 'in_app',
    isRead: false,
    relatedEntityType: 'vehicle',
    relatedEntityId: 'demo-veh-3',
    createdAt: now,
  });

  return added;
}

async function main() {
  if (process.env.NODE_ENV === 'production') {
    console.error('Refusing to run demo seed script while NODE_ENV=production.');
    process.exit(1);
  }

  const doClearOnly = hasFlag('--clear-demo');
  const doResetDemo = hasFlag('--reset-demo');
  const demoPassword =
    getArgValue('--demo-password=') || process.env.SEED_DEMO_PASSWORD?.trim() || '';

  if (demoPassword && demoPassword.length < 8) {
    console.error('Error: demo password must be at least 8 characters.');
    process.exit(1);
  }

  console.log('\n=== FirstGear Data Seed Utility ===');
  console.log(`Target database: ${DB_FILE}`);

  const summary = await withTransaction((db) => {
    // 1. Ensure an Owner actor exists (for audit log attribution)
    let owner: User | undefined = db.users.find((u) => u.role === 'OWNER');
    let ownerCreated = false;

    if (!owner) {
      const envEmail =
        getArgValue('--owner-email=')?.toLowerCase() ||
        process.env.INITIAL_OWNER_EMAIL?.trim().toLowerCase();
      const envPass =
        getArgValue('--owner-password=') || process.env.INITIAL_OWNER_PASSWORD?.trim();
      const envName =
        getArgValue('--owner-name=') ||
        process.env.INITIAL_OWNER_NAME?.trim() ||
        'FirstGear Owner';

      if (envEmail && envPass && envPass.length >= 8) {
        const now = new Date().toISOString();
        owner = {
          id: `user-${crypto.randomUUID()}`,
          email: envEmail,
          fullName: envName,
          phone: '',
          passwordHash: hashPassword(envPass),
          role: 'OWNER',
          isActive: true,
          createdAt: now,
          updatedAt: now,
        };
        db.users.push(owner);
        db.meta.ownerClaimed = true;
        ownerCreated = true;
      }
    }

    const actor: User =
      owner ??
      ({
        id: 'system-seed-cli',
        email: 'seed@local',
        fullName: 'CLI Seed Utility',
        phone: '',
        passwordHash: '',
        role: 'OWNER',
        isActive: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      } satisfies User);

    if (doClearOnly) {
      const baseCleared = clearDemoData(db, actor).removedCount;
      const extCleared = clearExtendedDemoData(db);
      return {
        mode: 'clear-demo' as const,
        message: `Removed ${baseCleared + extCleared} demo-tagged record(s). All real records preserved.`,
        ownerCreated,
        ownerEmail: owner?.email ?? null,
        demoUsersUpdated: 0,
        demoEmails: [] as string[],
        counts: summarize(db),
      };
    }

    let clearedCount = 0;
    if (doResetDemo) {
      clearedCount += clearDemoData(db, actor).removedCount;
      clearedCount += clearExtendedDemoData(db);
    }

    const baseResult = loadDemoData(db, actor);
    const effectiveDemoHash = demoPassword
      ? hashPassword(demoPassword)
      : hashPassword(crypto.randomBytes(18).toString('hex'));
    const extAdded = seedExtendedDemoData(db, actor, effectiveDemoHash);

    // Optionally apply a known local password to ALL [Demo] users for testing logins
    let demoUsersUpdated = 0;
    if (demoPassword) {
      for (const u of db.users) {
        if (u.isDemo) {
          u.passwordHash = effectiveDemoHash;
          u.updatedAt = new Date().toISOString();
          demoUsersUpdated++;
        }
      }
    }

    return {
      mode: doResetDemo ? ('reset-demo' as const) : ('seed' as const),
      message: doResetDemo
        ? `Reset complete: removed ${clearedCount} old demo record(s), added ${extAdded} extended record(s). ${baseResult.added}`
        : `${baseResult.added} Extended records added: ${extAdded}.`,
      ownerCreated,
      ownerEmail: owner?.email ?? null,
      demoUsersUpdated,
      demoEmails: db.users
        .filter((u) => u.isDemo)
        .map((u) => `${u.role.padEnd(10)} ${u.email}`),
      counts: summarize(db),
    };
  });

  console.log(`\nStatus: ${summary.message}`);
  if (summary.ownerCreated && summary.ownerEmail) {
    console.log(`Created Owner account: ${summary.ownerEmail}`);
  } else if (summary.mode !== 'clear-demo' && !summary.ownerEmail) {
    console.log(
      'Note: No OWNER account exists yet. Open /login to initialize one, or pass --owner-email & --owner-password.'
    );
  }

  console.log('\nDatabase record counts:');
  for (const [label, count] of Object.entries(summary.counts)) {
    console.log(`  - ${label}: ${count}`);
  }

  if (summary.demoEmails.length > 0) {
    console.log('\nDemo accounts:');
    for (const line of summary.demoEmails) {
      console.log(`  - ${line}`);
    }
    if (summary.demoUsersUpdated > 0) {
      console.log(`\nApplied your provided demo password to ${summary.demoUsersUpdated} demo account(s).`);
    } else {
      console.log(
        '\nTip: Pass --demo-password=YourPassword123 (or set SEED_DEMO_PASSWORD) to log in with the demo accounts.'
      );
    }
  }
  console.log('');
}

function summarize(db: DatabaseState) {
  return {
    Users: db.users.length,
    Learners: db.learnerProfiles.length,
    Courses: db.courses.length,
    'Practice Questions': db.practiceQuestions.length,
    'Practice Attempts': db.practiceAttempts.length,
    Enquiries: db.enquiries.length,
    Enrollments: db.enrollments.length,
    Vehicles: db.vehicles.length,
    'Maintenance / Breakdowns': db.vehicleMaintenance.length,
    'Traffic Fines': db.vehicleFines.length,
    'Instructor Leaves': db.instructorLeaves.length,
    Bookings: db.bookings.length,
    'Lesson Records': db.lessonRecords.length,
    'Theory/Sim Sessions': db.theorySimSessions.length,
    'RTO Applications': db.rtoApplications.length,
    Invoices: db.invoices.length,
    Payments: db.payments.length,
    'Instructor Payouts': db.instructorPayouts.length,
    'Support Tickets': db.supportTickets.length,
    'Compliance Alerts': db.complianceRecords.length,
    Notifications: db.notifications.length,
  };
}

main().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
