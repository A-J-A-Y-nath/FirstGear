import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  Course,
  DatabaseState,
  PracticeQuestion,
  Role,
  SystemSettings,
  User,
} from './types.ts';
import { hashPassword } from './security.ts';

export const DATA_DIR = path.resolve(process.cwd(), 'data');
export const UPLOAD_DIR = path.resolve(DATA_DIR, 'uploads');
export const DB_FILE = path.resolve(DATA_DIR, 'firstgear_db.json');

function ensureDirs(): void {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

function defaultSettings(now: string): SystemSettings {
  return {
    schoolName: 'FirstGear Driving School',
    tagline: 'Structured two-wheeler, car, and licence training.',
    address: '124 MG Road, Indiranagar, Bengaluru 560038',
    phone: '+91 80 4123 5678',
    email: 'admissions@firstgeardriving.local',
    website: 'http://localhost:3000',
    operatingStartHour: 6,
    operatingEndHour: 20,
    workingDays: [1, 2, 3, 4, 5, 6],
    carLessonMinutes: 45,
    scooterLessonMinutes: 30,
    cancellationWindowHours: 3,
    reservationHoldMinutes: 120,
    minLlWaitingDays: 30,
    llValidityMonths: 6,
    minAgeTwoWheelerGearless: 16,
    minAgeTwoWheelerGeared: 18,
    minAgeCar: 18,
    gstEnabled: false,
    gstRatePercent: 0,
    gstNumber: '',
    invoicePrefix: 'FG',
    nextInvoiceSeq: 1001,
    expiryWarningDays: 30,
    smtpConfigured: Boolean(process.env.SMTP_HOST && process.env.SMTP_FROM_EMAIL),
    smtpHost: process.env.SMTP_HOST || '',
    smtpFromEmail: process.env.SMTP_FROM_EMAIL || 'noreply@firstgear.local',
    onlineGatewayProvider: process.env.PAYMENT_GATEWAY_PROVIDER || '',
    onlineGatewayEnabled: Boolean(
      process.env.PAYMENT_GATEWAY_KEY_ID && process.env.PAYMENT_GATEWAY_KEY_SECRET
    ),
    updatedAt: now,
  };
}

function seedInitialCourses(now: string): Course[] {
  return [
    {
      id: 'course-two-wheeler',
      code: 'TW-BASIC',
      name: 'Two-Wheeler',
      description:
        'Balanced city riding fundamentals for gearless scooters with structured closed-track drills and road-sign preparation.',
      vehicleCategory: 'TWO_WHEELER',
      price: 3500,
      lessonCount: 10,
      lessonDurationMinutes: 30,
      theorySessions: 1,
      simulatorSessions: 0,
      pickupAvailable: false,
      includesLicenceAssistance: false,
      inclusions: [
        '10 scooter lessons of 30 minutes each',
        '1 road-sign & traffic rules class',
        'Helmet and dual-brake courtyard drills',
        'Progress card across balance, braking, and turns',
      ],
      isActive: true,
      isPerLesson: false,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'course-car-learner',
      code: 'CAR-LRN',
      name: 'Car Learner',
      description:
        'Complete dual-control car training covering clutch modulation, city traffic navigation, hill starts, and reverse parking.',
      vehicleCategory: 'CAR',
      price: 7500,
      lessonCount: 20,
      lessonDurationMinutes: 45,
      theorySessions: 1,
      simulatorSessions: 4,
      pickupAvailable: true,
      includesLicenceAssistance: false,
      inclusions: [
        '20 car lessons of 45 minutes each',
        'Home pickup and drop within service zone',
        'Classroom theory training session',
        '4 driving simulator sessions',
      ],
      isActive: true,
      isPerLesson: false,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'course-car-licence',
      code: 'CAR-LIC',
      name: 'Car + Licence',
      description:
        'End-to-end car training paired with document guidance, RTO test slot coordination, and a school vehicle on test day.',
      vehicleCategory: 'CAR',
      price: 10500,
      lessonCount: 20,
      lessonDurationMinutes: 45,
      theorySessions: 1,
      simulatorSessions: 4,
      pickupAvailable: true,
      includesLicenceAssistance: true,
      inclusions: [
        'Everything included in Car Learner',
        'Licence application assistance',
        'RTO driving test booking assistance',
        'School car provided for the driving test',
      ],
      isActive: true,
      isPerLesson: false,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'course-refresher',
      code: 'REF-1HR',
      name: 'Refresher',
      description:
        'Focused one-hour highway, parking, or traffic confidence sessions tailored for licensed drivers returning to the road.',
      vehicleCategory: 'CAR',
      price: 700,
      lessonCount: 1,
      lessonDurationMinutes: 60,
      theorySessions: 0,
      simulatorSessions: 0,
      pickupAvailable: true,
      includesLicenceAssistance: false,
      inclusions: [
        '1-hour practical lesson per booking',
        'Tailored focus: traffic, highways, or tight parking',
        'Licensed drivers with an existing permit',
        'Home pickup option subject to instructor schedule',
      ],
      isActive: true,
      isPerLesson: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'course-trial',
      code: 'TRIAL-30',
      name: 'Trial Lesson',
      description:
        'Single introductory assessment drive to evaluate comfort level before enrolling in a full training package.',
      vehicleCategory: 'BOTH',
      price: 400,
      lessonCount: 1,
      lessonDurationMinutes: 30,
      theorySessions: 0,
      simulatorSessions: 0,
      pickupAvailable: false,
      includesLicenceAssistance: false,
      inclusions: [
        '1 supervised 30-minute assessment lesson',
        'Instructor recommendation on suitable package',
        'Available for scooter or car learners',
      ],
      isActive: true,
      isPerLesson: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'course-extra',
      code: 'EXTRA-45',
      name: 'Extra Lesson',
      description:
        'Additional practical lesson credit for extra practice before or after an RTO driving test.',
      vehicleCategory: 'CAR',
      price: 550,
      lessonCount: 1,
      lessonDurationMinutes: 45,
      theorySessions: 0,
      simulatorSessions: 0,
      pickupAvailable: false,
      includesLicenceAssistance: false,
      inclusions: [
        '1 extra 45-minute practical car lesson',
        'Targeted practice on weak skill categories',
        'Recommended for RTO retest preparation',
      ],
      isActive: true,
      isPerLesson: true,
      createdAt: now,
      updatedAt: now,
    },
  ];
}

function seedPracticeQuestions(now: string): PracticeQuestion[] {
  const raw: Array<Omit<PracticeQuestion, 'id' | 'isActive' | 'createdAt'>> = [
    {
      category: 'Road Signs',
      signCode: 'STOP',
      prompt: 'What shape is a mandatory STOP sign on Indian roads?',
      options: ['Triangle', 'Octagon', 'Circle', 'Rectangle'],
      correctIndex: 1,
      explanation: 'A STOP sign is a red octagon so drivers can recognize it even from behind.',
    },
    {
      category: 'Road Signs',
      signCode: 'GIVE_WAY',
      prompt: 'What does an inverted red-bordered white triangle indicate?',
      options: ['One way ahead', 'Give way / Yield', 'No parking', 'Hospital ahead'],
      correctIndex: 1,
      explanation: 'An inverted triangle requires you to slow down and give way to traffic on the priority road.',
    },
    {
      category: 'Road Signs',
      signCode: 'NO_ENTRY',
      prompt: 'A circular sign with a red border and diagonal slash over a horn means:',
      options: ['Blow horn continuously', 'Horn prohibited', 'Sound zone', 'School crossing'],
      correctIndex: 1,
      explanation: 'A mandatory circular sign with a red slash over a horn designates a No Horn zone.',
    },
    {
      category: 'Road Signs',
      signCode: 'PED_CROSS',
      prompt: 'A red-bordered upright triangle with a pedestrian symbol indicates:',
      options: ['No pedestrians allowed', 'Pedestrian crossing ahead', 'Bus stop ahead', 'Footpath ends'],
      correctIndex: 1,
      explanation: 'Triangular signs are cautionary warnings; this warns of a pedestrian crossing ahead.',
    },
    {
      category: 'Road Signs',
      signCode: 'ONE_WAY',
      prompt: 'Blue circular signs generally communicate which type of road sign?',
      options: ['Warning signs', 'Mandatory / Compulsory instructions', 'Informatory signs only', 'Road construction'],
      correctIndex: 1,
      explanation: 'Blue circular signs specify mandatory actions such as Keep Left, Compulsory Turn Left, or Minimum Speed.',
    },
    {
      category: 'Road Signs',
      signCode: 'SPEED_40',
      prompt: 'What does a red circular sign displaying the number 40 indicate?',
      options: ['Recommended speed 40 km/h', 'Minimum speed 40 km/h', 'Maximum speed limit 40 km/h', 'Distance 40 km'],
      correctIndex: 2,
      explanation: 'A red-bordered circle with a speed figure prohibits exceeding that speed limit.',
    },
    {
      category: 'Road Signs',
      signCode: 'NO_UTURN',
      prompt: 'When you see a circular sign with a crossed U-turn arrow, you must:',
      options: ['Slow down before turning', 'Not make a U-turn', 'Make a U-turn ahead', 'Stop immediately'],
      correctIndex: 1,
      explanation: 'The crossed U-turn arrow is a prohibitory mandatory sign forbidding U-turns.',
    },
    {
      category: 'Traffic Rules',
      prompt: 'On a two-way road without lane dividers, you should generally overtake another vehicle from which side?',
      options: ['Left side', 'Right side', 'Either side depending on speed', 'Road shoulder'],
      correctIndex: 1,
      explanation: 'In left-hand driving regions like India, overtaking is permitted only from the right side when safe.',
    },
    {
      category: 'Traffic Rules',
      prompt: 'At an uncontrolled roundabout, which vehicle has the right of way?',
      options: [
        'The fastest approaching vehicle',
        'Vehicles already inside the roundabout coming from the right',
        'Vehicles entering from the left',
        'Larger commercial vehicles',
      ],
      correctIndex: 1,
      explanation: 'Always yield to traffic already on the roundabout approaching from your right.',
    },
    {
      category: 'Traffic Rules',
      prompt: 'What does a flashing amber traffic light indicate?',
      options: [
        'Stop and turn off engine',
        'Accelerate before it turns red',
        'Slow down and proceed with caution',
        'Road is closed',
      ],
      correctIndex: 2,
      explanation: 'Flashing amber signals drivers to reduce speed, check both ways, and proceed carefully.',
    },
    {
      category: 'Traffic Rules',
      prompt: 'Which lane should a slow-moving vehicle occupy on a multi-lane road?',
      options: ['Rightmost lane', 'Left lane', 'Center lane straddling', 'Opposite lane'],
      correctIndex: 1,
      explanation: 'Slow-moving vehicles keep to the left lane so faster traffic can overtake safely on the right.',
    },
    {
      category: 'Traffic Rules',
      prompt: 'When a vehicle displays a red "L" plate, what does the law require?',
      options: [
        'Drive only on highways',
        'Accompanied by a person holding a valid permanent licence for that vehicle class',
        'Use hazard lights constantly',
        'No helmet is required',
      ],
      correctIndex: 1,
      explanation: 'A learner driver must display "L" plates and be accompanied by a licensed instructor/driver.',
    },
    {
      category: 'Safety',
      prompt: 'What is the minimum safe braking practice when driving on wet or slippery roads?',
      options: [
        'Brake hard at the last moment',
        'Maintain longer following distance and apply progressive braking',
        'Shift directly into neutral',
        'Switch off headlights',
      ],
      correctIndex: 1,
      explanation: 'Longer stopping distance and smooth, progressive braking prevent skidding and aquaplaning.',
    },
    {
      category: 'Safety',
      prompt: 'When an ambulance approaches from behind with its siren on, what should you do?',
      options: [
        'Drive faster in front of it',
        'Keep to the left and give a clear path',
        'Stop in the middle of the lane',
        'Block the right lane',
      ],
      correctIndex: 1,
      explanation: 'Emergency vehicles must be given unobstructed free passage by moving safely to the side.',
    },
    {
      category: 'Safety',
      prompt: 'Before opening a parked car door toward the carriageway, what is the safest habit?',
      options: [
        'Open it rapidly',
        'Check mirrors and blind spot using your far hand (Dutch reach)',
        'Honk twice first',
        'Flash high beams',
      ],
      correctIndex: 1,
      explanation: 'Checking mirrors and shoulder over your right side prevents dooring cyclists and passing two-wheelers.',
    },
    {
      category: 'Traffic Rules',
      prompt: 'What is the typical validity period of a Learner’s Licence (LL) in India before renewal?',
      options: ['1 month', '3 months', '6 months', '2 years'],
      correctIndex: 2,
      explanation: 'Under standard Indian motor vehicle rules, a Learner’s Licence is valid for 6 months.',
    },
  ];
  return raw.map((q, idx) => ({
    ...q,
    id: `pq-seed-${idx + 1}`,
    isActive: true,
    createdAt: now,
  }));
}

function createEmptyDatabase(): DatabaseState {
  const now = new Date().toISOString();
  const db: DatabaseState = {
    meta: {
      version: 1,
      ownerClaimed: false,
      demoSeeded: false,
      createdAt: now,
      updatedAt: now,
    },
    settings: defaultSettings(now),
    users: [],
    revokedTokens: [],
    learnerProfiles: [],
    documents: [],
    enquiries: [],
    courses: seedInitialCourses(now),
    enrollments: [],
    vehicles: [],
    vehicleMaintenance: [],
    vehicleFines: [],
    instructorLeaves: [],
    bookings: [],
    lessonRecords: [],
    theorySimSessions: [],
    practiceQuestions: seedPracticeQuestions(now),
    practiceAttempts: [],
    rtoApplications: [],
    invoices: [],
    payments: [],
    refunds: [],
    instructorPayouts: [],
    notifications: [],
    supportTickets: [],
    complianceRecords: [],
    auditLogs: [],
    importHistory: [],
  };

  // Optional environment-variable bootstrap for first Owner (no hardcoded password!)
  const envEmail = process.env.INITIAL_OWNER_EMAIL?.trim().toLowerCase();
  const envPass = process.env.INITIAL_OWNER_PASSWORD?.trim();
  const envName = process.env.INITIAL_OWNER_NAME?.trim() || 'FirstGear Owner';
  if (envEmail && envPass && envPass.length >= 8) {
    db.users.push({
      id: `user-${crypto.randomUUID()}`,
      email: envEmail,
      fullName: envName,
      phone: '',
      passwordHash: hashPassword(envPass),
      role: 'OWNER',
      isActive: true,
      createdAt: now,
      updatedAt: now,
    });
    db.meta.ownerClaimed = true;
  }

  return db;
}

let cachedDb: DatabaseState | null = null;
let writeQueue: Promise<void> = Promise.resolve();

function persistToDisk(state: DatabaseState): void {
  ensureDirs();
  state.meta.updatedAt = new Date().toISOString();
  const tmpFile = `${DB_FILE}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(state, null, 2), 'utf8');
  fs.renameSync(tmpFile, DB_FILE);
}

export function getDb(): DatabaseState {
  if (cachedDb) return cachedDb;
  ensureDirs();
  if (fs.existsSync(DB_FILE)) {
    try {
      const raw = fs.readFileSync(DB_FILE, 'utf8');
      const parsed = JSON.parse(raw) as DatabaseState;
      if (parsed && parsed.meta && Array.isArray(parsed.users)) {
        cachedDb = parsed;
        // Re-check env Owner override if not claimed yet
        const envEmail = process.env.INITIAL_OWNER_EMAIL?.trim().toLowerCase();
        const envPass = process.env.INITIAL_OWNER_PASSWORD?.trim();
        if (
          envEmail &&
          envPass &&
          envPass.length >= 8 &&
          !cachedDb.users.some((u) => u.role === 'OWNER')
        ) {
          const now = new Date().toISOString();
          cachedDb.users.push({
            id: `user-${crypto.randomUUID()}`,
            email: envEmail,
            fullName: process.env.INITIAL_OWNER_NAME?.trim() || 'FirstGear Owner',
            phone: '',
            passwordHash: hashPassword(envPass),
            role: 'OWNER',
            isActive: true,
            createdAt: now,
            updatedAt: now,
          });
          cachedDb.meta.ownerClaimed = true;
          persistToDisk(cachedDb);
        }
        return cachedDb;
      }
    } catch {
      // If DB file is unreadable, preserve backup copy rather than silently deleting
      const backupPath = `${DB_FILE}.corrupt.${Date.now()}`;
      fs.copyFileSync(DB_FILE, backupPath);
    }
  }
  cachedDb = createEmptyDatabase();
  persistToDisk(cachedDb);
  return cachedDb;
}

export async function withTransaction<T>(mutator: (db: DatabaseState) => T | Promise<T>): Promise<T> {
  let result!: T;
  const run = async () => {
    const db = getDb();
    // Prune expired revoked tokens periodically
    const nowSec = Date.now();
    db.revokedTokens = db.revokedTokens.filter((t) => new Date(t.expiresAt).getTime() > nowSec);
    // Expire overdue pending booking reservations
    for (const b of db.bookings) {
      if (
        b.status === 'Pending' &&
        b.reservationExpiresAt &&
        new Date(b.reservationExpiresAt).getTime() < nowSec
      ) {
        b.status = 'Rejected';
        b.rejectionReason = 'Temporary reservation expired before staff approval.';
        b.updatedAt = new Date().toISOString();
      }
    }
    result = await mutator(db);
    persistToDisk(db);
  };
  writeQueue = writeQueue.then(run, run);
  await writeQueue;
  return result;
}

export function addAuditLog(
  db: DatabaseState,
  actor: Pick<User, 'id' | 'fullName' | 'role'> | { id: string; fullName: string; role: Role | string },
  action: string,
  entityType: string,
  entityId: string,
  oldValues?: Record<string, unknown> | null,
  newValues?: Record<string, unknown> | null
): void {
  db.auditLogs.unshift({
    id: `aud-${crypto.randomUUID()}`,
    userId: actor.id,
    userName: actor.fullName,
    role: actor.role,
    action,
    entityType,
    entityId,
    oldValues: oldValues ?? null,
    newValues: newValues ?? null,
    timestamp: new Date().toISOString(),
  });
  if (db.auditLogs.length > 5000) {
    db.auditLogs.length = 5000;
  }
}

export function pushNotification(
  db: DatabaseState,
  userId: string,
  title: string,
  message: string,
  eventType: string,
  opts?: { relatedEntityType?: string; relatedEntityId?: string; queueEmail?: boolean }
): void {
  const now = new Date().toISOString();
  db.notifications.unshift({
    id: `ntf-${crypto.randomUUID()}`,
    userId,
    title,
    message,
    eventType,
    channel: 'in_app',
    isRead: false,
    relatedEntityType: opts?.relatedEntityType,
    relatedEntityId: opts?.relatedEntityId,
    createdAt: now,
  });
  if (opts?.queueEmail && db.settings.smtpConfigured) {
    db.notifications.unshift({
      id: `ntf-${crypto.randomUUID()}`,
      userId,
      title: `[Email queued] ${title}`,
      message,
      eventType,
      channel: 'email_queued',
      isRead: true,
      relatedEntityType: opts?.relatedEntityType,
      relatedEntityId: opts?.relatedEntityId,
      createdAt: now,
    });
  }
  if (db.notifications.length > 3000) {
    db.notifications.length = 3000;
  }
}

export function notifyRole(
  db: DatabaseState,
  roles: Role[],
  title: string,
  message: string,
  eventType: string,
  opts?: { relatedEntityType?: string; relatedEntityId?: string }
): void {
  for (const user of db.users) {
    if (user.isActive && roles.includes(user.role)) {
      pushNotification(db, user.id, title, message, eventType, opts);
    }
  }
}

export function nextInvoiceNumber(db: DatabaseState): string {
  const prefix = db.settings.invoicePrefix || 'FG';
  const seq = db.settings.nextInvoiceSeq || 1001;
  db.settings.nextInvoiceSeq = seq + 1;
  const year = new Date().getFullYear();
  return `${prefix}-${year}-${seq}`;
}

export function nextTicketNumber(db: DatabaseState): string {
  const seq = 1000 + db.supportTickets.length + 1;
  return `TKT-${new Date().getFullYear()}-${seq}`;
}

// Explicit development/demo data seeding (ONLY called when Owner explicitly requests it)
export function loadDemoData(db: DatabaseState, ownerActor: User): { added: string } {
  if (db.meta.demoSeeded) {
    return { added: 'Demo data is already loaded.' };
  }
  const now = new Date().toISOString();
  const today = new Date().toISOString().slice(0, 10);
  const plusDays = (n: number) => {
    const d = new Date();
    d.setDate(d.getDate() + n);
    return d.toISOString().slice(0, 10);
  };
  const minusDays = (n: number) => plusDays(-n);
  const randomDemoPass = hashPassword(crypto.randomBytes(18).toString('hex'));

  const staffId = 'demo-staff-1';
  const inst1Id = 'demo-inst-1';
  const inst2Id = 'demo-inst-2';
  const lrnUser1Id = 'demo-lrn-user-1';
  const lrnUser2Id = 'demo-lrn-user-2';
  const lrn1Id = 'demo-lrn-1';
  const lrn2Id = 'demo-lrn-2';

  db.users.push(
    {
      id: staffId,
      email: 'priya.office@demo.firstgear.local',
      fullName: 'Priya Nair [Demo Staff]',
      phone: '+91 98000 11001',
      passwordHash: randomDemoPass,
      role: 'STAFF',
      isActive: true,
      shiftStart: '08:00',
      shiftEnd: '18:00',
      workingDays: [1, 2, 3, 4, 5, 6],
      isDemo: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: inst1Id,
      email: 'arjun.inst@demo.firstgear.local',
      fullName: 'Arjun Menon [Demo Instructor]',
      phone: '+91 98000 11002',
      passwordHash: randomDemoPass,
      role: 'INSTRUCTOR',
      isActive: true,
      hourlyRate: 350,
      qualifications: 'LMV & MCWG Certified Trainer (8 yrs)',
      specializations: ['CAR'],
      shiftStart: '06:00',
      shiftEnd: '14:00',
      workingDays: [1, 2, 3, 4, 5, 6],
      isDemo: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: inst2Id,
      email: 'kavitha.inst@demo.firstgear.local',
      fullName: 'Kavitha Rao [Demo Instructor]',
      phone: '+91 98000 11003',
      passwordHash: randomDemoPass,
      role: 'INSTRUCTOR',
      isActive: true,
      hourlyRate: 300,
      qualifications: 'Two-Wheeler & Car Trainer (6 yrs)',
      specializations: ['TWO_WHEELER', 'CAR'],
      shiftStart: '12:00',
      shiftEnd: '20:00',
      workingDays: [1, 2, 3, 4, 5, 6],
      isDemo: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: lrnUser1Id,
      email: 'rohan.learner@demo.firstgear.local',
      fullName: 'Rohan Kulkarni [Demo Learner]',
      phone: '+91 98000 22001',
      passwordHash: randomDemoPass,
      role: 'LEARNER',
      isActive: true,
      isDemo: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: lrnUser2Id,
      email: 'ananya.learner@demo.firstgear.local',
      fullName: 'Ananya Sharma [Demo Learner]',
      phone: '+91 98000 22002',
      passwordHash: randomDemoPass,
      role: 'LEARNER',
      isActive: true,
      isDemo: true,
      createdAt: now,
      updatedAt: now,
    }
  );

  db.learnerProfiles.push(
    {
      id: lrn1Id,
      userId: lrnUser1Id,
      dob: '2003-04-14',
      address: '42 12th Main, HAL 2nd Stage, Bengaluru',
      emergencyContactName: 'Suresh Kulkarni',
      emergencyContactPhone: '+91 98000 22099',
      llNumber: 'KA03-2026-004198',
      llIssueDate: minusDays(40),
      llExpiryDate: plusDays(140),
      registrationStatus: 'Approved',
      reviewedByUserId: staffId,
      reviewedAt: minusDays(45),
      eligibilityApproved: true,
      agreementAcceptedAt: minusDays(45),
      agreementVersion: 'v1.0',
      preferredVehicle: 'CAR',
      preferredTiming: 'Morning (07:00–10:00)',
      pickupLocation: 'HAL 2nd Stage Bus Stop',
      assignedStaffId: staffId,
      isDemo: true,
      createdAt: minusDays(46),
      updatedAt: now,
    },
    {
      id: lrn2Id,
      userId: lrnUser2Id,
      dob: '2007-08-22',
      address: '19 4th Cross, Koramangala, Bengaluru',
      emergencyContactName: 'Meera Sharma',
      emergencyContactPhone: '+91 98000 22088',
      parentGuardianName: 'Meera Sharma',
      parentGuardianPhone: '+91 98000 22088',
      parentGuardianRelation: 'Mother',
      registrationStatus: 'Approved',
      reviewedByUserId: staffId,
      reviewedAt: minusDays(12),
      eligibilityApproved: true,
      agreementAcceptedAt: minusDays(12),
      agreementVersion: 'v1.0',
      preferredVehicle: 'TWO_WHEELER',
      preferredTiming: 'Afternoon (14:00–17:00)',
      assignedStaffId: staffId,
      isDemo: true,
      createdAt: minusDays(14),
      updatedAt: now,
    }
  );

  db.vehicles.push(
    {
      id: 'demo-veh-1',
      registrationNumber: 'KA-03-FG-1041',
      category: 'CAR',
      make: 'Maruti Suzuki',
      model: 'Swift Dual-Control',
      year: 2024,
      fuelType: 'Petrol',
      insuranceExpiry: plusDays(190),
      pucExpiry: plusDays(21),
      fitnessExpiry: plusDays(320),
      odometerKm: 18420,
      status: 'Available',
      isDemo: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'demo-veh-2',
      registrationNumber: 'KA-03-FG-2088',
      category: 'TWO_WHEELER',
      make: 'Honda',
      model: 'Activa 6G',
      year: 2025,
      fuelType: 'Petrol',
      insuranceExpiry: plusDays(280),
      pucExpiry: plusDays(120),
      fitnessExpiry: plusDays(450),
      odometerKm: 6210,
      status: 'Available',
      isDemo: true,
      createdAt: now,
      updatedAt: now,
    }
  );

  db.vehicleMaintenance.push({
    id: 'demo-mnt-1',
    vehicleId: 'demo-veh-1',
    type: 'Fuel',
    title: 'Full Tank Refill',
    description: 'Regular petrol refill',
    cost: 2800,
    odometerKm: 18400,
    date: minusDays(4),
    status: 'Resolved',
    reportedByUserId: inst1Id,
    isDemo: true,
    createdAt: minusDays(4),
  });

  db.enquiries.push(
    {
      id: 'demo-enq-1',
      name: 'Vikram Joshi [Demo]',
      phone: '+91 98000 33001',
      email: 'vikram@demo.firstgear.local',
      dob: '1999-11-05',
      preferredVehicle: 'CAR',
      courseId: 'course-car-licence',
      llStatus: 'None',
      preferredTiming: 'Morning',
      pickupLocation: 'Domlur',
      source: 'Website',
      notes: 'Interested in weekend + morning slots.',
      assignedStaffId: staffId,
      status: 'New',
      followUpDate: today,
      followUpRemark: 'Call to schedule trial drive.',
      history: [{ at: minusDays(1), byUserId: staffId, byName: 'Priya Nair [Demo Staff]', note: 'Enquiry received from website form.' }],
      isDemo: true,
      createdAt: minusDays(1),
      updatedAt: minusDays(1),
    },
    {
      id: 'demo-enq-2',
      name: 'Sneha Reddy [Demo]',
      phone: '+91 98000 33002',
      preferredVehicle: 'TWO_WHEELER',
      courseId: 'course-two-wheeler',
      llStatus: 'Applied',
      source: 'Walk-in',
      assignedStaffId: staffId,
      status: 'Trial Scheduled',
      followUpDate: minusDays(2),
      followUpRemark: 'Confirm scooter helmet size before trial.',
      history: [{ at: minusDays(3), byUserId: staffId, byName: 'Priya Nair [Demo Staff]', note: 'Walked in at front desk.' }],
      isDemo: true,
      createdAt: minusDays(3),
      updatedAt: minusDays(2),
    }
  );

  db.enrollments.push(
    {
      id: 'demo-enr-1',
      learnerId: lrn1Id,
      courseId: 'course-car-licence',
      status: 'Active',
      includedLessons: 20,
      completedLessons: 1,
      remainingLessons: 19,
      extraLessons: 0,
      missedLessons: 0,
      cancelledCountedLessons: 0,
      agreementAcceptedAt: minusDays(45),
      startDate: minusDays(40),
      isDemo: true,
      createdAt: minusDays(45),
      updatedAt: now,
    },
    {
      id: 'demo-enr-2',
      learnerId: lrn2Id,
      courseId: 'course-two-wheeler',
      status: 'Active',
      includedLessons: 10,
      completedLessons: 0,
      remainingLessons: 10,
      extraLessons: 0,
      missedLessons: 0,
      cancelledCountedLessons: 0,
      agreementAcceptedAt: minusDays(12),
      startDate: minusDays(10),
      isDemo: true,
      createdAt: minusDays(12),
      updatedAt: now,
    }
  );

  db.bookings.push(
    {
      id: 'demo-bkg-1',
      enrollmentId: 'demo-enr-1',
      learnerId: lrn1Id,
      courseId: 'course-car-licence',
      instructorId: inst1Id,
      vehicleId: 'demo-veh-1',
      date: minusDays(2),
      startTime: '08:00',
      endTime: '08:45',
      durationMinutes: 45,
      pickupLocation: 'HAL 2nd Stage Bus Stop',
      pickupRequested: true,
      status: 'Completed',
      countedAgainstAllowance: true,
      createdByUserId: lrnUser1Id,
      approvedByUserId: staffId,
      approvedAt: minusDays(3),
      isDemo: true,
      createdAt: minusDays(3),
      updatedAt: minusDays(2),
    },
    {
      id: 'demo-bkg-2',
      enrollmentId: 'demo-enr-1',
      learnerId: lrn1Id,
      courseId: 'course-car-licence',
      instructorId: inst1Id,
      vehicleId: 'demo-veh-1',
      date: plusDays(1),
      startTime: '08:00',
      endTime: '08:45',
      durationMinutes: 45,
      pickupLocation: 'HAL 2nd Stage Bus Stop',
      pickupRequested: true,
      status: 'Confirmed',
      countedAgainstAllowance: false,
      createdByUserId: lrnUser1Id,
      approvedByUserId: staffId,
      approvedAt: today,
      isDemo: true,
      createdAt: today,
      updatedAt: today,
    },
    {
      id: 'demo-bkg-3',
      enrollmentId: 'demo-enr-2',
      learnerId: lrn2Id,
      courseId: 'course-two-wheeler',
      instructorId: inst2Id,
      vehicleId: 'demo-veh-2',
      date: plusDays(1),
      startTime: '15:00',
      endTime: '15:30',
      durationMinutes: 30,
      pickupRequested: false,
      status: 'Pending',
      reservationExpiresAt: new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString(),
      countedAgainstAllowance: false,
      createdByUserId: lrnUser2Id,
      isDemo: true,
      createdAt: now,
      updatedAt: now,
    }
  );

  db.lessonRecords.push({
    id: 'demo-lr-1',
    bookingId: 'demo-bkg-1',
    enrollmentId: 'demo-enr-1',
    learnerId: lrn1Id,
    instructorId: inst1Id,
    vehicleId: 'demo-veh-1',
    date: minusDays(2),
    startTime: '08:00',
    endTime: '08:45',
    durationMinutes: 45,
    attendance: 'Present',
    skillsPractised: ['Steering', 'Clutch', 'Braking'],
    skillRatings: { Steering: 'Good', Clutch: 'Developing', Braking: 'Good' },
    overallPerformance: 'Good',
    remarks: 'Smooth lane discipline in morning traffic.',
    recommendedNextPractice: 'Hill start and half-clutch balance.',
    isPublished: true,
    creditDeducted: true,
    history: [],
    recordedByUserId: inst1Id,
    isDemo: true,
    createdAt: minusDays(2),
    updatedAt: minusDays(2),
  });

  db.theorySimSessions.push({
    id: 'demo-ts-1',
    type: 'Simulator',
    title: 'Car Simulator Batch #1 – Junction Control',
    courseCategory: 'CAR',
    date: plusDays(2),
    startTime: '11:00',
    endTime: '12:00',
    trainerId: inst1Id,
    learnerIds: [lrn1Id],
    attendance: {},
    remarks: {},
    status: 'Scheduled',
    isDemo: true,
    createdAt: now,
    updatedAt: now,
  });

  db.rtoApplications.push({
    id: 'demo-rto-1',
    learnerId: lrn1Id,
    enrollmentId: 'demo-enr-1',
    vehicleCategory: 'CAR',
    applicationStatus: 'LL Issued',
    llAppliedDate: minusDays(44),
    llNumber: 'KA03-2026-004198',
    llIssueDate: minusDays(40),
    llExpiryDate: plusDays(140),
    attemptNumber: 1,
    result: 'Pending',
    extraLessonsRecommended: 0,
    history: [{ at: minusDays(40), byUserId: staffId, byName: 'Priya Nair [Demo Staff]', note: 'LL issued and verified.' }],
    isDemo: true,
    createdAt: minusDays(44),
    updatedAt: now,
  });

  const invNo = nextInvoiceNumber(db);
  db.invoices.push({
    id: 'demo-inv-1',
    invoiceNumber: invNo,
    learnerId: lrn1Id,
    enrollmentId: 'demo-enr-1',
    issueDate: minusDays(45),
    dueDate: minusDays(35),
    lineItems: [
      { id: 'li-1', description: 'Car + Licence Course Package', category: 'School Fee', amount: 10500, taxable: true },
      { id: 'li-2', description: 'Official RTO Fee (Pass-through)', category: 'Government/RTO Fee', amount: 950, taxable: false },
    ],
    schoolSubtotal: 10500,
    governmentFeesTotal: 950,
    gstRate: 0,
    gstAmount: 0,
    totalAmount: 11450,
    paidAmount: 6450,
    refundedAmount: 0,
    outstandingBalance: 5000,
    status: 'Partially Paid',
    createdByUserId: staffId,
    isDemo: true,
    createdAt: minusDays(45),
    updatedAt: minusDays(45),
  });

  db.payments.push({
    id: 'demo-pay-1',
    invoiceId: 'demo-inv-1',
    learnerId: lrn1Id,
    amount: 6450,
    schoolPortion: 5500,
    governmentPortion: 950,
    paymentMethod: 'UPI',
    paymentDate: minusDays(45),
    transactionReference: 'DEMO-UPI-20261104',
    verificationStatus: 'Verified',
    recordedByUserId: staffId,
    notes: 'Initial enrollment installment',
    isDemo: true,
    createdAt: minusDays(45),
  });

  db.supportTickets.push({
    id: 'demo-tkt-1',
    ticketNumber: nextTicketNumber(db),
    learnerId: lrn1Id,
    userId: lrnUser1Id,
    subject: 'Confirm pickup point for next lesson',
    category: 'Scheduling',
    description: 'Can the instructor pick up from gate 2 instead of the main bus stop?',
    assignedStaffId: staffId,
    status: 'Open',
    createdAt: minusDays(1),
    updatedAt: minusDays(1),
  });

  db.complianceRecords.push({
    id: 'demo-cmp-1',
    category: 'PUC',
    title: 'Swift KA-03-FG-1041 PUC Certificate',
    referenceNumber: 'PUC-KA03-88912',
    relatedEntityType: 'vehicle',
    relatedEntityId: 'demo-veh-1',
    expiryDate: plusDays(21),
    notes: 'Renewal due soon',
    createdAt: now,
  });

  db.meta.demoSeeded = true;
  addAuditLog(db, ownerActor, 'DEMO_DATA_LOADED', 'system', 'demo', null, { note: 'Explicit development demo dataset loaded' });
  return { added: 'Demo records loaded (marked with [Demo] tags for safe removal).' };
}

export function clearDemoData(db: DatabaseState, ownerActor: User): { removedCount: number } {
  let count = 0;
  const filterDemo = <T extends { isDemo?: boolean }>(arr: T[]): T[] => {
    const kept = arr.filter((item) => !item.isDemo);
    count += arr.length - kept.length;
    return kept;
  };
  db.users = filterDemo(db.users);
  db.learnerProfiles = filterDemo(db.learnerProfiles);
  db.enquiries = filterDemo(db.enquiries);
  db.enrollments = filterDemo(db.enrollments);
  db.vehicles = filterDemo(db.vehicles);
  db.vehicleMaintenance = filterDemo(db.vehicleMaintenance);
  db.bookings = filterDemo(db.bookings);
  db.lessonRecords = filterDemo(db.lessonRecords);
  db.theorySimSessions = filterDemo(db.theorySimSessions);
  db.rtoApplications = filterDemo(db.rtoApplications);
  db.invoices = filterDemo(db.invoices);
  db.payments = filterDemo(db.payments);
  db.supportTickets = db.supportTickets.filter((t) => {
    const isDemo = t.id.startsWith('demo-');
    if (isDemo) count++;
    return !isDemo;
  });
  db.complianceRecords = db.complianceRecords.filter((c) => {
    const isDemo = c.id.startsWith('demo-');
    if (isDemo) count++;
    return !isDemo;
  });
  db.meta.demoSeeded = false;
  addAuditLog(db, ownerActor, 'DEMO_DATA_REMOVED', 'system', 'demo', null, { removedCount: count });
  return { removedCount: count };
}
