import type { Request, Response, NextFunction } from 'express';
import { getDb } from './store.ts';
import { verifyJwt } from './security.ts';
import type { Role, User } from './types.ts';

export interface AuthedRequest extends Request {
  user?: User;
  tokenJti?: string;
  tokenExp?: number;
}

export function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  let token = '';
  if (header && header.startsWith('Bearer ')) {
    token = header.slice(7).trim();
  }
  if (!token) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const claims = verifyJwt(token);
  if (!claims) {
    res.status(401).json({ error: 'Invalid or expired session token.' });
    return;
  }
  const db = getDb();
  if (db.revokedTokens.some((r) => r.jti === claims.jti)) {
    res.status(401).json({ error: 'Session has been revoked. Please sign in again.' });
    return;
  }
  const user = db.users.find((u) => u.id === claims.sub);
  if (!user || !user.isActive) {
    res.status(401).json({ error: 'User account is inactive or no longer exists.' });
    return;
  }
  req.user = user;
  req.tokenJti = claims.jti;
  req.tokenExp = claims.exp;
  next();
}

export function requireRole(...allowed: Role[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!allowed.includes(req.user.role)) {
      res.status(403).json({ error: 'You do not have permission to perform this action.' });
      return;
    }
    next();
  };
}

export function getLearnerProfileForUser(userId: string) {
  return getDb().learnerProfiles.find((lp) => lp.userId === userId) || null;
}

export function handleZodError(res: Response, err: unknown): boolean {
  if (err && typeof err === 'object' && 'issues' in err) {
    const issues = (err as { issues: Array<{ path: (string | number)[]; message: string }> }).issues;
    const msg = issues.map((i) => `${i.path.join('.') || 'field'}: ${i.message}`).join('; ');
    res.status(400).json({ error: msg, details: issues });
    return true;
  }
  return false;
}
