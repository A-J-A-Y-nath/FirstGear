/**
 * FirstGear End-to-End API & Business Workflow Verification Suite
 * Exercises auth, RBAC, enquiries, learners, scheduling conflicts, breakdowns,
 * atomic single-time lesson credit deduction, practice tests, RTO, separate
 * school vs govt fee billing, duplicate payment rejection, refunds, payouts,
 * reports, tickets, compliance, and audit logs.
 */
import assert from 'node:assert/strict';

const BASE = process.env.TEST_BASE_URL || 'http://127.0.0.1:3001/api/v1';

async function api(path, { method = 'GET', token, body } = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try { json = text ? JSON.parse(text) : null; } catch { json = { raw: text }; }
  return { status: res.status, json };
}

async function run() {
  let passed = 0;
  const check = (name, fn) => Promise.resolve().then(fn).then(() => {
    passed++;
    console.log(`PASS: ${name}`);
  });

  await check('Health endpoint responds ok', async () => {
    const r = await api('/health');
    assert.equal(r.status, 200);
    assert.equal(r.json.status, 'ok');
  });

  await check('Public bootstrap exposes 4 core courses + setupRequired', async () => {
    const r = await api('/public/bootstrap');
    assert.equal(r.status, 200);
    assert.equal(r.json.setupRequired, true);
    const names = r.json.courses.map((c) => c.name);
    for (const reqName of ['Two-Wheeler', 'Car Learner', 'Car + Licence', 'Refresher']) {
      assert.ok(names.includes(reqName), `Missing course ${reqName}`);
    }
  });

  let ownerToken, staffToken, instToken, learnerToken;
  let staffId, instId, vehicleId, learnerId, enrollmentId, bookingId, invoiceId, paymentId;

  await check('First-run Owner setup succeeds once and locks afterwards', async () => {
    const r1 = await api('/auth/setup-owner', {
      method: 'POST',
      body: { fullName: 'Test Owner', email: 'owner@test.local', phone: '9000000001', password: 'StrongPassword123!' },
    });
    assert.equal(r1.status, 201);
    ownerToken = r1.json.token;

    const r2 = await api('/auth/setup-owner', {
      method: 'POST',
      body: { fullName: 'Second Owner', email: 'owner2@test.local', password: 'StrongPassword123!' },
    });
    assert.equal(r2.status, 409);
  });

  await check('Owner creates Staff & Instructor accounts', async () => {
    const rs = await api('/users', {
      method: 'POST',
      token: ownerToken,
      body: { fullName: 'Office Staff', email: 'staff@test.local', phone: '9000000002', password: 'StaffPassword123!', role: 'STAFF' },
    });
    assert.equal(rs.status, 201);
    staffId = rs.json.id;

    const ri = await api('/users', {
      method: 'POST',
      token: ownerToken,
      body: { fullName: 'Trainer One', email: 'inst@test.local', phone: '9000000003', password: 'InstPassword123!', role: 'INSTRUCTOR', hourlyRate: 400 },
    });
    assert.equal(ri.status, 201);
    instId = ri.json.id;

    staffToken = (await api('/auth/login', { method: 'POST', body: { email: 'staff@test.local', password: 'StaffPassword123!' } })).json.token;
    instToken = (await api('/auth/login', { method: 'POST', body: { email: 'inst@test.local', password: 'InstPassword123!' } })).json.token;
  });

  await check('RBAC blocks Staff from Owner-only courses, reports, audit logs, and user creation', async () => {
    assert.equal((await api('/reports/analytics', { token: staffToken })).status, 403);
    assert.equal((await api('/audit-logs', { token: staffToken })).status, 403);
    assert.equal((await api('/courses', { method: 'POST', token: staffToken, body: { code: 'X', name: 'X', description: 'X desc', vehicleCategory: 'CAR', price: 100, lessonCount: 1, lessonDurationMinutes: 45 } })).status, 403);
    assert.equal((await api('/users', { method: 'POST', token: staffToken, body: { fullName: 'Bad', email: 'b@t.l', password: 'Password123!', role: 'STAFF' } })).status, 403);
  });

  await check('Enquiry creation & direct conversion into learner + enrollment', async () => {
    const enq = await api('/enquiries', {
      method: 'POST',
      token: staffToken,
      body: { name: 'Converted Learner', phone: '9888877777', email: 'conv@test.local', source: 'Walk-in', preferredVehicle: 'CAR' },
    });
    assert.equal(enq.status, 201);

    const conv = await api(`/enquiries/${enq.json.id}/convert`, {
      method: 'POST',
      token: staffToken,
      body: {
        email: 'conv@test.local',
        tempPassword: 'LearnerPassword123!',
        dob: '2000-05-15',
        address: '10 Main Street, Bengaluru',
        emergencyContactName: 'Parent One',
        emergencyContactPhone: '9888800000',
        courseId: 'course-car-licence',
      },
    });
    assert.equal(conv.status, 201);
    learnerId = conv.json.learnerId;
    enrollmentId = conv.json.enrollmentId;
    learnerToken = (await api('/auth/login', { method: 'POST', body: { email: 'conv@test.local', password: 'LearnerPassword123!' } })).json.token;
  });

  await check('Vehicle creation & Instructor breakdown blocks bookings until cleared', async () => {
    const v = await api('/vehicles', {
      method: 'POST',
      token: ownerToken,
      body: {
        registrationNumber: 'KA-01-TEST-01',
        category: 'CAR',
        make: 'Maruti',
        model: 'Swift',
        year: 2024,
        fuelType: 'Petrol',
        insuranceExpiry: '2028-01-01',
        pucExpiry: '2027-06-01',
        fitnessExpiry: '2028-12-01',
        odometerKm: 5000,
      },
    });
    assert.equal(v.status, 201);
    vehicleId = v.json.id;

    const brk = await api('/vehicles/maintenance', {
      method: 'POST',
      token: instToken,
      body: { vehicleId, type: 'Breakdown', title: 'Clutch pedal stuck', date: '2026-12-20' },
    });
    assert.equal(brk.status, 201);
    assert.equal(brk.json.vehicleStatus, 'Under Review');

    const blocked = await api('/bookings', {
      method: 'POST',
      token: learnerToken,
      body: { enrollmentId, instructorId: instId, vehicleId, date: '2026-12-21', startTime: '08:00' },
    });
    assert.equal(blocked.status, 409);

    const cleared = await api(`/vehicles/maintenance/${brk.json.entry.id}/clear`, {
      method: 'POST',
      token: staffToken,
      body: { resolutionNote: 'Clutch cable replaced and test driven.' },
    });
    assert.equal(cleared.status, 200);
  });

  await check('Booking request, overlap prevention, approval, and single-time credit deduction', async () => {
    const b1 = await api('/bookings', {
      method: 'POST',
      token: learnerToken,
      body: { enrollmentId, instructorId: instId, vehicleId, date: '2026-12-21', startTime: '08:00' },
    });
    assert.equal(b1.status, 201);
    bookingId = b1.json.id;

    // Overlapping booking must fail
    const overlap = await api('/bookings', {
      method: 'POST',
      token: staffToken,
      body: { enrollmentId, instructorId: instId, vehicleId, date: '2026-12-21', startTime: '08:15' },
    });
    assert.equal(overlap.status, 409);

    const app = await api(`/bookings/${bookingId}/approve`, { method: 'POST', token: staffToken });
    assert.equal(app.status, 200);
    assert.equal(app.json.status, 'Confirmed');

    const rec = await api('/lesson-records', {
      method: 'POST',
      token: instToken,
      body: {
        bookingId,
        attendance: 'Present',
        skillsPractised: ['Steering', 'Clutch'],
        overallPerformance: 'Good',
        remarks: 'Solid first drive.',
      },
    });
    assert.equal(rec.status, 201);

    // Duplicate record must fail (never double-deduct credit!)
    const dup = await api('/lesson-records', {
      method: 'POST',
      token: instToken,
      body: { bookingId, attendance: 'Present', overallPerformance: 'Good' },
    });
    assert.equal(dup.status, 409);

    const enrList = await api('/enrollments', { token: learnerToken });
    const myEnr = enrList.json.find((e) => e.id === enrollmentId);
    assert.equal(myEnr.completedLessons, 1);
    assert.equal(myEnr.remainingLessons, 19);
  });

  await check('Practice test scoring works and returns disclaimer', async () => {
    const qs = await api('/practice/questions', { token: learnerToken });
    assert.ok(qs.json.length >= 10);
    const att = await api('/practice/attempts', {
      method: 'POST',
      token: learnerToken,
      body: {
        startedAt: new Date().toISOString(),
        durationSeconds: 45,
        answers: qs.json.slice(0, 5).map((q) => ({ questionId: q.id, selectedIndex: 1 })),
      },
    });
    assert.equal(att.status, 201);
    assert.ok(att.json.disclaimer.includes('not official RTO'));
  });

  await check('Invoice separates school & govt fees; duplicate payment blocked; Staff blocked from refund approval', async () => {
    const inv = await api('/invoices', {
      method: 'POST',
      token: staffToken,
      body: {
        learnerId,
        enrollmentId,
        dueDate: '2026-12-30',
        lineItems: [
          { description: 'Car + Licence Package', category: 'School Fee', amount: 10500, taxable: true },
          { description: 'RTO Fee', category: 'Government/RTO Fee', amount: 950, taxable: false },
        ],
      },
    });
    assert.equal(inv.status, 201);
    assert.equal(inv.json.schoolSubtotal, 10500);
    assert.equal(inv.json.governmentFeesTotal, 950);
    invoiceId = inv.json.id;

    const p1 = await api('/payments', {
      method: 'POST',
      token: staffToken,
      body: { invoiceId, amount: 5950, paymentMethod: 'UPI', paymentDate: '2026-12-21', transactionReference: 'UTR-UNIQUE-001' },
    });
    assert.equal(p1.status, 201);
    assert.equal(p1.json.payment.governmentPortion, 950);
    assert.equal(p1.json.payment.schoolPortion, 5000);
    paymentId = p1.json.payment.id;

    const pDup = await api('/payments', {
      method: 'POST',
      token: staffToken,
      body: { invoiceId, amount: 1000, paymentMethod: 'UPI', paymentDate: '2026-12-21', transactionReference: 'UTR-UNIQUE-001' },
    });
    assert.equal(pDup.status, 409);

    const refReq = await api('/refunds', {
      method: 'POST',
      token: staffToken,
      body: { paymentId, amount: 500, reason: 'Overpayment adjustment' },
    });
    assert.equal(refReq.status, 201);
    assert.equal(refReq.json.status, 'Requested');

    // Staff cannot approve refund
    assert.equal((await api(`/refunds/${refReq.json.id}/decide`, { method: 'POST', token: staffToken, body: { decision: 'Approved' } })).status, 403);
    // Owner approves refund
    const refApp = await api(`/refunds/${refReq.json.id}/decide`, { method: 'POST', token: ownerToken, body: { decision: 'Approved' } });
    assert.equal(refApp.status, 200);
    assert.equal(refApp.json.status, 'Approved');
  });

  await check('Owner calculates & authorizes hourly instructor payout', async () => {
    const po = await api('/payouts/calculate', {
      method: 'POST',
      token: ownerToken,
      body: { instructorId: instId, periodStart: '2026-12-01', periodEnd: '2026-12-31' },
    });
    assert.equal(po.status, 201);
    assert.equal(po.json.completedHours, 0.75);
    assert.equal(po.json.netAmount, 300); // 0.75h * ₹400/h

    const auth = await api(`/payouts/${po.json.id}/authorize`, { method: 'POST', token: ownerToken, body: { markPaid: true } });
    assert.equal(auth.status, 200);
    assert.equal(auth.json.status, 'Paid');
  });

  await check('Owner reports exclude government fees from school revenue', async () => {
    const rep = await api('/reports/analytics', { token: ownerToken });
    assert.equal(rep.status, 200);
    assert.equal(rep.json.summary.schoolRevenueTotal, 5000);
    assert.equal(rep.json.summary.governmentFeesCollected, 950);
    assert.equal(rep.json.summary.netSchoolRevenue, 4500);
  });

  await check('Support ticket lifecycle & CSV duplicate detection', async () => {
    const t = await api('/tickets', {
      method: 'POST',
      token: learnerToken,
      body: { subject: 'Pickup location change', category: 'Scheduling', description: 'Please pick up near east gate.' },
    });
    assert.equal(t.status, 201);
    const upd = await api(`/tickets/${t.json.id}`, {
      method: 'PATCH',
      token: staffToken,
      body: { status: 'Resolved', resolutionNotes: 'Updated pickup note.' },
    });
    assert.equal(upd.status, 200);

    const csv = 'registrationNumber,category,make,model,year\nKA-01-TEST-01,CAR,Maruti,Swift,2024\nKA-02-NEW-02,TWO_WHEELER,Honda,Activa,2025';
    const imp = await api('/imports', {
      method: 'POST',
      token: ownerToken,
      body: { entityType: 'vehicles', fileName: 'fleet.csv', csvText: csv },
    });
    assert.equal(imp.status, 201);
    assert.equal(imp.json.importedCount, 1);
    assert.equal(imp.json.skippedCount, 1);
  });

  console.log(`\nALL ${passed} WORKFLOW TEST GROUPS PASSED.`);
}

run().catch((err) => {
  console.error('TEST FAILED:', err);
  process.exit(1);
});
