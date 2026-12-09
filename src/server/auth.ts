import crypto from 'node:crypto';
import { Request, Response, NextFunction } from 'express';
import { adminAuth } from '../lib/firebase-admin.ts';
import { DecodedIdToken } from 'firebase-admin/auth';
import { getAdminPasscodeHash, getOrCreateUser } from '../db/repository.ts';

const EPHEMERAL_SESSION_SECRET =
  process.env.ADMIN_SESSION_SECRET || crypto.randomBytes(32).toString('hex');

export interface AdminTokenPayload {
  sub: string;
  role: 'admin';
  authMode: 'passcode' | 'firebase';
  exp: number;
}

export interface AuthRequest extends Request {
  adminSession?: AdminTokenPayload;
  firebaseUser?: DecodedIdToken;
}

export function hashAdminPasscode(passcode: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(passcode, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyScryptHash(passcode: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) {
    return false;
  }
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;

  try {
    const keyBuf = Buffer.from(keyHex, 'hex');
    const derived = crypto.scryptSync(passcode, salt, keyBuf.length);
    if (derived.length !== keyBuf.length) return false;
    return crypto.timingSafeEqual(derived, keyBuf);
  } catch {
    return false;
  }
}

function isValidEnvHash(value: string | undefined): value is string {
  if (!value) return false;
  const trimmed = value.trim();
  if (!trimmed || trimmed.startsWith('MY_') || trimmed.startsWith('YOUR_')) {
    return false;
  }
  const isScrypt = /^[a-f0-9]{16,}:[a-f0-9]{32,}$/i.test(trimmed);
  const isSha256 = /^[a-f0-9]{64}$/i.test(trimmed);
  return isScrypt || isSha256;
}

export function verifyPasscodeAgainstEnvOrClaimed(
  passcode: string,
  envHash: string | undefined,
  claimedHash: string | null | undefined
): boolean {
  if (isValidEnvHash(envHash)) {
    const trimmedEnv = envHash.trim();
    if (trimmedEnv.includes(':')) {
      return verifyScryptHash(passcode, trimmedEnv);
    }
    const sha256Hex = crypto.createHash('sha256').update(passcode).digest('hex');
    const targetBuf = Buffer.from(trimmedEnv.toLowerCase(), 'utf8');
    const candidateBuf = Buffer.from(sha256Hex, 'utf8');
    if (targetBuf.length === candidateBuf.length) {
      return crypto.timingSafeEqual(targetBuf, candidateBuf);
    }
    return false;
  }

  if (claimedHash) {
    return verifyScryptHash(passcode, claimedHash);
  }

  return false;
}

export function issueAdminSessionToken(sub: string, authMode: 'passcode' | 'firebase'): string {
  const payload: AdminTokenPayload = {
    sub,
    role: 'admin',
    authMode,
    exp: Date.now() + 1000 * 60 * 60 * 8, // 8 hours
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const signature = crypto
    .createHmac('sha256', EPHEMERAL_SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  return `adm.${encoded}.${signature}`;
}

export function verifyAdminSessionToken(token: string): AdminTokenPayload | null {
  if (!token.startsWith('adm.')) return null;
  const segments = token.split('.');
  if (segments.length !== 3) return null;
  const [, encoded, signature] = segments;

  const expectedSig = crypto
    .createHmac('sha256', EPHEMERAL_SESSION_SECRET)
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(signature, 'utf8');
  const expBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as AdminTokenPayload;
    if (!parsed.exp || parsed.exp < Date.now() || parsed.role !== 'admin') {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function getAdminAuthStatus(): Promise<{
  configured: boolean;
  mode: 'env' | 'claimed' | 'unclaimed';
}> {
  if (isValidEnvHash(process.env.ADMIN_PASSWORD_HASH)) {
    return { configured: true, mode: 'env' };
  }
  const claimed = await getAdminPasscodeHash();
  if (claimed) {
    return { configured: true, mode: 'claimed' };
  }
  return { configured: false, mode: 'unclaimed' };
}

export const requireAdminAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Akses ditolak: token otorisasi tidak ditemukan.' });
  }

  const token = authHeader.slice('Bearer '.length).trim();

  // 1. Check server-signed Admin Session Bearer Token
  const adminPayload = verifyAdminSessionToken(token);
  if (adminPayload) {
    req.adminSession = adminPayload;
    return next();
  }

  // 2. Check Firebase Auth ID Token
  try {
    const decodedToken = await adminAuth.verifyIdToken(token);
    req.firebaseUser = decodedToken;
    if (decodedToken.uid && decodedToken.email) {
      await getOrCreateUser(decodedToken.uid, decodedToken.email);
    }
    req.adminSession = {
      sub: decodedToken.email || decodedToken.uid,
      role: 'admin',
      authMode: 'firebase',
      exp: Date.now() + 3600_000,
    };
    return next();
  } catch {
    return res.status(401).json({ error: 'Sesi admin tidak valid atau telah berakhir.' });
  }
};
