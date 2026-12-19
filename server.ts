/**
 * FirstGear Live Preview Server (Express + Vite Middleware)
 *
 * Implements the exact same `/api/v1/*` contract as the Python FastAPI backend
 * (`backend/app/main.py`) so the interactive preview works end-to-end inside
 * environments where PostgreSQL / Python pip are not provisioned.
 *
 * For production and local full-stack development with PostgreSQL, run the
 * FastAPI backend in `backend/` and set `VITE_API_BASE_URL=http://localhost:8000/api/v1`.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import dotenv from 'dotenv';
import express, {type NextFunction, type Request, type Response} from 'express';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

type UserRole = 'admin_owner' | 'office_staff' | 'instructor' | 'learner_parent';

interface UserRecord {
  id: string;
  email: string;
  full_name: string;
  password_hash: string;
  role: UserRole;
  is_active: boolean;
  last_login_at: string | null;
  created_at: string;
  updated_at: string;
}

interface JwtPayload {
  sub: string;
  role: UserRole;
  jti: string;
  iat: number;
  exp: number;
  type: 'access';
}

const ROLE_LABELS: Record<UserRole, string> = {
  admin_owner: 'Admin / Owner',
  office_staff: 'Office Staff',
  instructor: 'Instructor',
  learner_parent: 'Learner / Parent',
};

const ROLE_PERMISSIONS: Record<UserRole, string[]> = {
  admin_owner: [
    'admin:access',
    'instructor:access',
    'learner_parent:access',
    'office_staff:access',
    'system:health_read',
    'users:create',
    'users:read',
  ],
  office_staff: ['office_staff:access', 'system:health_read'],
  instructor: ['instructor:access', 'system:health_read'],
  learner_parent: ['learner_parent:access'],
};

const VALID_ROLES = new Set<UserRole>(['admin_owner', 'office_staff', 'instructor', 'learner_parent']);

// Security: read JWT secret from env or generate an ephemeral CSPRNG secret in memory.
const envJwtSecret = process.env.JWT_SECRET_KEY?.trim() ?? '';
const JWT_SECRET =
  envJwtSecret && !envJwtSecret.startsWith('CHANGE_ME')
    ? envJwtSecret
    : crypto.randomBytes(32).toString('hex');

const TOKEN_TTL_SECONDS = Math.max(
  300,
  Number.parseInt(process.env.JWT_ACCESS_TOKEN_EXPIRE_MINUTES ?? '60', 10) * 60 || 3600,
);

const usersById = new Map<string, UserRecord>();
const revokedJtis = new Set<string>();

function nowIso(): string {
  return new Date().toISOString();
}

function hashPassword(plain: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(plain, salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

function verifyPassword(plain: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 3 || parts[0] !== 'scrypt') {
    return false;
  }
  const [, salt, hashHex] = parts;
  const candidate = crypto.scryptSync(plain, salt, 64);
  const expected = Buffer.from(hashHex, 'hex');
  if (candidate.length !== expected.length) {
    return false;
  }
  return crypto.timingSafeEqual(candidate, expected);
}

function base64UrlEncode(input: Buffer | string): string {
  return Buffer.from(input).toString('base64url');
}

function signJwt(payload: JwtPayload): string {
  const header = base64UrlEncode(JSON.stringify({alg: 'HS256', typ: 'JWT'}));
  const body = base64UrlEncode(JSON.stringify(payload));
  const signature = crypto
    .createHmac('sha256', JWT_SECRET)
    .update(`${header}.${body}`)
    .digest('base64url');
  return `${header}.${body}.${signature}`;
}

function verifyJwt(token: string): JwtPayload {
  const segments = token.split('.');
  if (segments.length !== 3) {
    throw new Error('INVALID_TOKEN');
  }
  const [header, body, sig] = segments;
  const expectedSig = crypto
    .createHmac('sha256', JWT_SECRET)
    .update(`${header}.${body}`)
    .digest();
  const actualSig = Buffer.from(sig, 'base64url');
  if (expectedSig.length !== actualSig.length || !crypto.timingSafeEqual(expectedSig, actualSig)) {
    throw new Error('INVALID_TOKEN');
  }
  const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as JwtPayload;
  if (!payload.sub || !payload.jti || !payload.role || !payload.exp || payload.type !== 'access') {
    throw new Error('INVALID_TOKEN');
  }
  if (payload.exp <= Math.floor(Date.now() / 1000)) {
    throw new Error('TOKEN_EXPIRED');
  }
  return payload;
}

function sendOk<T>(res: Response, data: T, statusCode = 200, message?: string): void {
  res.status(statusCode).json({
    success: true,
    data,
    ...(message ? {message} : {}),
    meta: {timestamp: nowIso()},
  });
}

function sendErr(
  res: Response,
  statusCode: number,
  code: string,
  message: string,
  details: unknown = null,
): void {
  res.status(statusCode).json({
    success: false,
    error: {code, message, details},
    meta: {timestamp: nowIso()},
  });
}

function serializeUser(user: UserRecord, includePermissions = true) {
  const base = {
    id: user.id,
    email: user.email,
    full_name: user.full_name,
    role: user.role,
    role_label: ROLE_LABELS[user.role],
    is_active: user.is_active,
    last_login_at: user.last_login_at,
    created_at: user.created_at,
    updated_at: user.updated_at,
  };
  if (includePermissions) {
    return {...base, permissions: ROLE_PERMISSIONS[user.role]};
  }
  return base;
}

function findUserByEmail(email: string): UserRecord | undefined {
  const normalized = email.trim().toLowerCase();
  for (const user of usersById.values()) {
    if (user.email.toLowerCase() === normalized) {
      return user;
    }
  }
  return undefined;
}

function countAdmins(): number {
  let count = 0;
  for (const user of usersById.values()) {
    if (user.role === 'admin_owner') {
      count += 1;
    }
  }
  return count;
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

// Optional env-driven initial Admin/Owner seed (never hardcodes passwords)
const envAdminEmail = process.env.INITIAL_ADMIN_EMAIL?.trim().toLowerCase() ?? '';
const envAdminPassword = process.env.INITIAL_ADMIN_PASSWORD ?? '';
const envAdminName = process.env.INITIAL_ADMIN_FULL_NAME?.trim() || 'School Owner';

if (
  envAdminEmail &&
  isValidEmail(envAdminEmail) &&
  envAdminPassword.length >= 8 &&
  !envAdminPassword.startsWith('CHANGE_ME')
) {
  const timestamp = nowIso();
  const id = crypto.randomUUID();
  usersById.set(id, {
    id,
    email: envAdminEmail,
    full_name: envAdminName,
    password_hash: hashPassword(envAdminPassword),
    role: 'admin_owner',
    is_active: true,
    last_login_at: null,
    created_at: timestamp,
    updated_at: timestamp,
  });
}

interface AuthedRequest extends Request {
  authUser?: UserRecord;
  authPayload?: JwtPayload;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    sendErr(res, 401, 'AUTH_REQUIRED', 'Authentication credentials were not provided.');
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  let payload: JwtPayload;
  try {
    payload = verifyJwt(token);
  } catch (err) {
    if (err instanceof Error && err.message === 'TOKEN_EXPIRED') {
      sendErr(res, 401, 'TOKEN_EXPIRED', 'Your session has expired. Please sign in again.');
      return;
    }
    sendErr(res, 401, 'INVALID_TOKEN', 'Invalid authentication token.');
    return;
  }

  if (revokedJtis.has(payload.jti)) {
    sendErr(res, 401, 'TOKEN_REVOKED', 'This session has been signed out. Please sign in again.');
    return;
  }

  const user = usersById.get(payload.sub);
  if (!user) {
    sendErr(res, 401, 'USER_NOT_FOUND', 'Authenticated account no longer exists.');
    return;
  }
  if (!user.is_active) {
    sendErr(res, 403, 'ACCOUNT_DISABLED', 'This account has been deactivated.');
    return;
  }

  req.authUser = user;
  req.authPayload = payload;
  next();
}

function requireRoles(...allowed: UserRole[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction): void => {
    if (!req.authUser || !allowed.includes(req.authUser.role)) {
      sendErr(res, 403, 'FORBIDDEN', 'You do not have permission to access this resource.');
      return;
    }
    next();
  };
}

const app = express();
app.disable('x-powered-by');
app.use(express.json({limit: '1mb'}));

// Explicit origin check (no wildcard CORS for authenticated API)
const configuredOrigins = (process.env.CORS_ALLOWED_ORIGINS ?? '')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

app.use('/api', (req, res, next) => {
  const origin = req.headers.origin;
  if (origin && configuredOrigins.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type, Accept');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  }
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  next();
});

// ---- Health Endpoints ----
app.get('/api/v1/health', (_req, res) => {
  sendOk(
    res,
    {
      status: 'ok',
      service: 'FirstGear API (Preview Adapter)',
      version: '1.0.0',
      environment: process.env.NODE_ENV ?? 'development',
    },
    200,
    'API service is reachable.',
  );
});

app.get('/api/v1/health/db', (_req, res) => {
  // Honest reporting: PostgreSQL is not provisioned inside this sandbox preview.
  res.status(503).json({
    success: false,
    data: {
      status: 'unavailable',
      database: 'postgresql',
      mode: 'preview_memory_adapter',
      detail:
        'PostgreSQL is not available in this sandbox preview. Authentication currently uses an ephemeral in-memory preview adapter; run backend/ with PostgreSQL locally for persistent storage.',
    },
    message: 'PostgreSQL database is not connected in preview mode.',
    meta: {timestamp: nowIso()},
  });
});

// ---- Auth Endpoints ----
app.get('/api/v1/auth/setup-status', (_req, res) => {
  const requiresAdmin = countAdmins() === 0;
  const setupAllowed = (process.env.ALLOW_FIRST_RUN_ADMIN_SETUP ?? 'true').toLowerCase() !== 'false';
  sendOk(res, {
    requires_initial_admin: requiresAdmin,
    setup_enabled: requiresAdmin && setupAllowed,
  });
});

app.post('/api/v1/auth/setup-admin', (req, res) => {
  const setupAllowed = (process.env.ALLOW_FIRST_RUN_ADMIN_SETUP ?? 'true').toLowerCase() !== 'false';
  if (!setupAllowed) {
    sendErr(res, 403, 'SETUP_DISABLED', 'First-run admin setup is disabled.');
    return;
  }
  if (countAdmins() > 0) {
    sendErr(res, 409, 'ADMIN_ALREADY_EXISTS', 'An Admin/Owner account has already been initialized.');
    return;
  }

  const fullName = typeof req.body?.full_name === 'string' ? req.body.full_name.trim() : '';
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  const validationErrors: Array<{field: string; message: string}> = [];
  if (fullName.length < 2) validationErrors.push({field: 'full_name', message: 'Enter at least 2 characters.'});
  if (!isValidEmail(email)) validationErrors.push({field: 'email', message: 'Enter a valid email address.'});
  if (password.length < 8) validationErrors.push({field: 'password', message: 'Use at least 8 characters.'});
  if (validationErrors.length > 0) {
    sendErr(res, 422, 'VALIDATION_ERROR', 'One or more request fields failed validation.', validationErrors);
    return;
  }

  if (findUserByEmail(email)) {
    sendErr(res, 409, 'EMAIL_ALREADY_EXISTS', 'An account with this email address already exists.');
    return;
  }

  const timestamp = nowIso();
  const user: UserRecord = {
    id: crypto.randomUUID(),
    email,
    full_name: fullName,
    password_hash: hashPassword(password),
    role: 'admin_owner',
    is_active: true,
    last_login_at: null,
    created_at: timestamp,
    updated_at: timestamp,
  };
  usersById.set(user.id, user);

  sendOk(
    res,
    serializeUser(user, true),
    201,
    'Initial Admin/Owner account created. You can now sign in.',
  );
});

app.post('/api/v1/auth/login', (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!isValidEmail(email) || !password) {
    sendErr(res, 422, 'VALIDATION_ERROR', 'Enter a valid email address and password.');
    return;
  }

  const user = findUserByEmail(email);
  if (!user || !verifyPassword(password, user.password_hash)) {
    sendErr(res, 401, 'INVALID_CREDENTIALS', 'Invalid email address or password.');
    return;
  }
  if (!user.is_active) {
    sendErr(res, 403, 'ACCOUNT_DISABLED', 'This account has been deactivated. Contact your administrator.');
    return;
  }

  const timestamp = nowIso();
  user.last_login_at = timestamp;
  user.updated_at = timestamp;

  const nowSec = Math.floor(Date.now() / 1000);
  const accessToken = signJwt({
    sub: user.id,
    role: user.role,
    jti: crypto.randomUUID(),
    iat: nowSec,
    exp: nowSec + TOKEN_TTL_SECONDS,
    type: 'access',
  });

  sendOk(
    res,
    {
      access_token: accessToken,
      token_type: 'bearer',
      expires_in: TOKEN_TTL_SECONDS,
      user: serializeUser(user, true),
    },
    200,
    'Signed in successfully.',
  );
});

app.get('/api/v1/auth/me', requireAuth, (req: AuthedRequest, res) => {
  sendOk(res, serializeUser(req.authUser!, true));
});

app.post('/api/v1/auth/logout', requireAuth, (req: AuthedRequest, res) => {
  revokedJtis.add(req.authPayload!.jti);
  sendOk(res, {revoked: true}, 200, 'Signed out and token invalidated.');
});

// ---- Developer Module Foundation Endpoints ----
app.get(
  '/api/v1/admin/overview',
  requireAuth,
  requireRoles('admin_owner'),
  (req: AuthedRequest, res) => {
    sendOk(
      res,
      {
        module: 'admin',
        owner: 'Developer 1',
        authenticated_user_id: req.authUser!.id,
        status: 'foundation_ready',
      },
      200,
      'Admin/Owner module boundary verified.',
    );
  },
);

app.get(
  '/api/v1/admin/users',
  requireAuth,
  requireRoles('admin_owner'),
  (req: AuthedRequest, res) => {
    const page = Math.max(1, Number.parseInt(String(req.query.page ?? '1'), 10) || 1);
    const pageSize = Math.min(100, Math.max(1, Number.parseInt(String(req.query.page_size ?? '20'), 10) || 20));
    const roleFilter = typeof req.query.role === 'string' && req.query.role.trim() ? req.query.role.trim() : null;
    const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';

    let filtered = Array.from(usersById.values());
    if (roleFilter && VALID_ROLES.has(roleFilter as UserRole)) {
      filtered = filtered.filter((u) => u.role === roleFilter);
    }
    if (search) {
      filtered = filtered.filter(
        (u) => u.email.toLowerCase().includes(search) || u.full_name.toLowerCase().includes(search),
      );
    }

    filtered.sort((a, b) => b.created_at.localeCompare(a.created_at));
    const total = filtered.length;
    const offset = (page - 1) * pageSize;
    const items = filtered.slice(offset, offset + pageSize).map((u) => serializeUser(u, false));

    sendOk(res, {page, page_size: pageSize, total, items});
  },
);

app.post(
  '/api/v1/admin/users',
  requireAuth,
  requireRoles('admin_owner'),
  (req: AuthedRequest, res) => {
    const fullName = typeof req.body?.full_name === 'string' ? req.body.full_name.trim() : '';
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const role = typeof req.body?.role === 'string' ? (req.body.role.trim() as UserRole) : ('' as UserRole);

    const errors: Array<{field: string; message: string}> = [];
    if (fullName.length < 2) errors.push({field: 'full_name', message: 'Enter at least 2 characters.'});
    if (!isValidEmail(email)) errors.push({field: 'email', message: 'Enter a valid email address.'});
    if (password.length < 8) errors.push({field: 'password', message: 'Use at least 8 characters.'});
    if (!VALID_ROLES.has(role)) errors.push({field: 'role', message: 'Select a valid FirstGear role.'});
    if (errors.length > 0) {
      sendErr(res, 422, 'VALIDATION_ERROR', 'One or more request fields failed validation.', errors);
      return;
    }

    if (findUserByEmail(email)) {
      sendErr(res, 409, 'EMAIL_ALREADY_EXISTS', 'An account with this email address already exists.');
      return;
    }

    const timestamp = nowIso();
    const user: UserRecord = {
      id: crypto.randomUUID(),
      email,
      full_name: fullName,
      password_hash: hashPassword(password),
      role,
      is_active: true,
      last_login_at: null,
      created_at: timestamp,
      updated_at: timestamp,
    };
    usersById.set(user.id, user);

    sendOk(res, serializeUser(user, false), 201, 'User account created successfully.');
  },
);

app.get(
  '/api/v1/office-staff/overview',
  requireAuth,
  requireRoles('admin_owner', 'office_staff'),
  (req: AuthedRequest, res) => {
    sendOk(res, {
      module: 'office_staff',
      owner: 'Developer 2',
      authenticated_user_id: req.authUser!.id,
      status: 'foundation_ready',
    });
  },
);

app.get(
  '/api/v1/instructor/overview',
  requireAuth,
  requireRoles('admin_owner', 'instructor'),
  (req: AuthedRequest, res) => {
    sendOk(res, {
      module: 'instructor',
      owner: 'Developer 3',
      authenticated_user_id: req.authUser!.id,
      status: 'foundation_ready',
    });
  },
);

app.get(
  '/api/v1/learner-parent/overview',
  requireAuth,
  requireRoles('admin_owner', 'learner_parent'),
  (req: AuthedRequest, res) => {
    sendOk(res, {
      module: 'learner_parent',
      owner: 'Developer 4',
      authenticated_user_id: req.authUser!.id,
      status: 'foundation_ready',
    });
  },
);

// Catch unknown /api routes with standard JSON envelope
app.use('/api', (_req, res) => {
  sendErr(res, 404, 'NOT_FOUND', 'API endpoint not found.');
});

// JSON parse / unexpected error handler
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof SyntaxError && 'body' in err) {
    sendErr(res, 400, 'INVALID_JSON', 'Request body contains invalid JSON.');
    return;
  }
  sendErr(res, 500, 'INTERNAL_SERVER_ERROR', 'An unexpected server error occurred.');
});

async function startServer() {
  const port = Number.parseInt(process.env.PORT ?? '3000', 10) || 3000;
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {middlewareMode: true},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`FirstGear server running on http://0.0.0.0:${port}`);
  });
}

void startServer();
