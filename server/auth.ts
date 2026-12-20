import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import { getDb, type OwnerRecord } from './store';

const SESSION_SECRET = process.env.SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');
const TOKEN_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

interface TokenPayload {
  sub: string;
  pv: string;
  iat: number;
  exp: number;
}

export interface AuthedRequest extends Request {
  owner?: OwnerRecord;
}

export function hashPassword(password: string, salt?: string): Promise<{ hash: string; salt: string }> {
  const actualSalt = salt || crypto.randomBytes(16).toString('hex');
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, actualSalt, 64, (err, derivedKey) => {
      if (err) return reject(err);
      resolve({ hash: derivedKey.toString('hex'), salt: actualSalt });
    });
  });
}

export async function verifyPassword(password: string, salt: string, storedHash: string): Promise<boolean> {
  const { hash } = await hashPassword(password, salt);
  const a = Buffer.from(hash, 'hex');
  const b = Buffer.from(storedHash, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function base64UrlEncode(input: string): string {
  return Buffer.from(input, 'utf8').toString('base64url');
}

function base64UrlDecode(input: string): string {
  return Buffer.from(input, 'base64url').toString('utf8');
}

function sign(data: string): string {
  return crypto.createHmac('sha256', SESSION_SECRET).update(data).digest('base64url');
}

export function issueToken(owner: OwnerRecord): { token: string; expiresAt: string } {
  const now = Date.now();
  const payload: TokenPayload = {
    sub: owner.id,
    pv: owner.passwordVersion,
    iat: now,
    exp: now + TOKEN_TTL_MS,
  };
  const body = base64UrlEncode(JSON.stringify(payload));
  const signature = sign(body);
  return {
    token: `${body}.${signature}`,
    expiresAt: new Date(payload.exp).toISOString(),
  };
}

export function verifyToken(token: string): OwnerRecord | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  if (!body || !sig) return null;

  const expectedSig = sign(body);
  const sigBuf = Buffer.from(sig, 'utf8');
  const expBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return null;

  let payload: TokenPayload;
  try {
    payload = JSON.parse(base64UrlDecode(body)) as TokenPayload;
  } catch {
    return null;
  }

  if (!payload || typeof payload.exp !== 'number' || Date.now() > payload.exp) {
    return null;
  }

  const db = getDb();
  const owner = db.owner;
  if (!owner) return null;
  if (owner.id !== payload.sub || owner.passwordVersion !== payload.pv) return null;
  return owner;
}

export function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  const owner = verifyToken(token);
  if (!owner) {
    res.status(401).json({ error: 'Invalid or expired session. Please sign in again.' });
    return;
  }
  req.owner = owner;
  next();
}

// Simple in-memory rate limiter for auth endpoints
const attempts = new Map<string, { count: number; resetAt: number }>();

export function rateLimitAuth(maxAttempts = 12, windowMs = 10 * 60 * 1000) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const key = req.ip || req.socket.remoteAddress || 'unknown';
    const now = Date.now();
    const record = attempts.get(key);
    if (!record || now > record.resetAt) {
      attempts.set(key, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }
    if (record.count >= maxAttempts) {
      res.status(429).json({ error: 'Too many authentication attempts. Please wait a few minutes and try again.' });
      return;
    }
    record.count += 1;
    next();
  };
}
