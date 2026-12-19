import crypto from 'node:crypto';
import path from 'node:path';
import type { Role, VehicleCategory, SystemSettings } from './types.ts';

// JWT secret read from environment with in-memory random fallback (never hardcoded)
const RUNTIME_JWT_SECRET =
  process.env.JWT_SECRET && process.env.JWT_SECRET.trim().length >= 16
    ? process.env.JWT_SECRET.trim()
    : crypto.randomBytes(32).toString('hex');

const TOKEN_TTL_SECONDS = Math.max(
  60,
  Number(process.env.ACCESS_TOKEN_EXPIRE_MINUTES || 480) * 60
);

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  if (!stored || !stored.startsWith('scrypt:')) return false;
  const parts = stored.split(':');
  if (parts.length !== 3) return false;
  const [, salt, originalHex] = parts;
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  const originalBuf = Buffer.from(originalHex, 'hex');
  if (derivedBuf.length !== originalBuf.length) return false;
  return crypto.timingSafeEqual(derivedBuf, originalBuf);
}

export interface JwtClaims {
  sub: string;
  role: Role;
  email: string;
  name: string;
  jti: string;
  iat: number;
  exp: number;
}

function base64UrlEncode(input: Buffer | string): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function base64UrlDecode(input: string): string {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + '='.repeat(padLen), 'base64').toString('utf8');
}

export function signJwt(payload: {
  sub: string;
  role: Role;
  email: string;
  name: string;
}): { token: string; claims: JwtClaims } {
  const now = Math.floor(Date.now() / 1000);
  const claims: JwtClaims = {
    ...payload,
    jti: crypto.randomUUID(),
    iat: now,
    exp: now + TOKEN_TTL_SECONDS,
  };
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = base64UrlEncode(JSON.stringify(claims));
  const sig = base64UrlEncode(
    crypto.createHmac('sha256', RUNTIME_JWT_SECRET).update(`${header}.${body}`).digest()
  );
  return { token: `${header}.${body}.${sig}`, claims };
}

export function verifyJwt(token: string): JwtClaims | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [header, body, sig] = parts;
    const expected = base64UrlEncode(
      crypto.createHmac('sha256', RUNTIME_JWT_SECRET).update(`${header}.${body}`).digest()
    );
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const claims = JSON.parse(base64UrlDecode(body)) as JwtClaims;
    if (!claims.sub || !claims.exp || !claims.jti) return null;
    if (claims.exp < Math.floor(Date.now() / 1000)) return null;
    return claims;
  } catch {
    return null;
  }
}

export function sanitizeUser<T extends { passwordHash?: string }>(user: T): Omit<T, 'passwordHash'> {
  const { passwordHash: _omit, ...safe } = user;
  return safe;
}

export function confinePath(baseDir: string, unsafeRelative: string): string | null {
  const resolvedBase = path.resolve(baseDir);
  const resolvedTarget = path.resolve(resolvedBase, unsafeRelative);
  if (!resolvedTarget.startsWith(resolvedBase + path.sep)) {
    return null;
  }
  return resolvedTarget;
}

export function sanitizeOriginalFilename(name: string): string {
  const base = path.basename(name || 'document');
  return base.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120) || 'document';
}

const ALLOWED_MIME_TYPES = new Map<string, string>([
  ['application/pdf', '.pdf'],
  ['image/jpeg', '.jpg'],
  ['image/png', '.png'],
]);

export function validateUploadedFile(
  mimeType: string,
  buffer: Buffer,
  maxBytes = 5 * 1024 * 1024
): { ok: true; ext: string } | { ok: false; error: string } {
  const ext = ALLOWED_MIME_TYPES.get(mimeType);
  if (!ext) {
    return { ok: false, error: 'Only PDF, JPG, and PNG files are allowed.' };
  }
  if (buffer.length === 0) {
    return { ok: false, error: 'Uploaded file is empty.' };
  }
  if (buffer.length > maxBytes) {
    return { ok: false, error: 'File exceeds the 5 MB upload limit.' };
  }
  // Verify magic bytes match declared MIME type
  if (mimeType === 'application/pdf') {
    const header = buffer.subarray(0, 5).toString('ascii');
    if (header !== '%PDF-') return { ok: false, error: 'Invalid PDF file signature.' };
  } else if (mimeType === 'image/jpeg') {
    if (buffer.length < 3 || buffer[0] !== 0xff || buffer[1] !== 0xd8 || buffer[2] !== 0xff) {
      return { ok: false, error: 'Invalid JPEG file signature.' };
    }
  } else if (mimeType === 'image/png') {
    const pngSig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    if (buffer.length < 8 || !buffer.subarray(0, 8).equals(pngSig)) {
      return { ok: false, error: 'Invalid PNG file signature.' };
    }
  }
  return { ok: true, ext };
}

export function calculateAge(dob: string): number | null {
  if (!dob) return null;
  const birth = new Date(dob);
  if (Number.isNaN(birth.getTime())) return null;
  const today = new Date();
  let age = today.getFullYear() - birth.getFullYear();
  const m = today.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) {
    age -= 1;
  }
  return age >= 0 && age < 120 ? age : null;
}

export function evaluateEligibility(
  dob: string | undefined,
  category: VehicleCategory,
  settings: SystemSettings
): { age: number | null; eligible: boolean; warnings: string[] } {
  const age = dob ? calculateAge(dob) : null;
  const warnings: string[] = [];
  if (age === null) {
    warnings.push('Date of birth is missing or invalid; staff verification is required.');
    return { age: null, eligible: false, warnings };
  }
  if (category === 'TWO_WHEELER') {
    if (age < settings.minAgeTwoWheelerGearless) {
      warnings.push(
        `Learner is ${age} yrs old. Minimum configured age for gearless two-wheelers is ${settings.minAgeTwoWheelerGearless} yrs.`
      );
      return { age, eligible: false, warnings };
    }
    if (age < settings.minAgeTwoWheelerGeared) {
      warnings.push(
        `Learner is ${age} yrs old: eligible for gearless scooters (${settings.minAgeTwoWheelerGearless}+), not geared motorcycles (${settings.minAgeTwoWheelerGeared}+). Guardian consent required.`
      );
    }
  } else {
    if (age < settings.minAgeCar) {
      warnings.push(
        `Learner is ${age} yrs old. Minimum configured age for car training and licence is ${settings.minAgeCar} yrs.`
      );
      return { age, eligible: false, warnings };
    }
  }
  return { age, eligible: true, warnings };
}

export function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

export function minutesToTime(total: number): string {
  const h = Math.floor(total / 60);
  const m = total % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function rangesOverlap(startA: number, endA: number, startB: number, endB: number): boolean {
  return startA < endB && startB < endA;
}

export function csvEscape(value: unknown): string {
  const str = String(value ?? '');
  // Guard against spreadsheet formula injection
  const neutralized = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\n\r]/.test(neutralized)) {
    return `"${neutralized.replace(/"/g, '""')}"`;
  }
  return neutralized;
}

export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  const cleaned = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (inQuotes) {
      if (ch === '"' && cleaned[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && cleaned[i + 1] === '\n') i++;
      row.push(field.trim());
      if (row.some((cell) => cell !== '')) rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  row.push(field.trim());
  if (row.some((cell) => cell !== '')) rows.push(row);
  return rows;
}
