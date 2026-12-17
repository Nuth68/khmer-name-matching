import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

export type BackendRole = 'SUPERADMIN' | 'ADMIN' | 'REVIEWER' | 'VIEWER';
export type AccountStatus = 'PENDING' | 'ACTIVE' | 'REJECTED' | 'SUSPENDED';

export interface AccessTokenClaims {
  sub: string;
  role: BackendRole;
  orgId: string;
  iat: number;
  exp: number;
}

export const ACCESS_TOKEN_TTL_SECONDS = 900; // 15 minutes
export const REFRESH_TOKEN_TTL_DAYS = 7;

export function getJwtSecret(): string {
  return process.env.JWT_SECRET || 'dev-only-insecure-secret-change-in-prod';
}

export function normalizeRole(rawRole: string): BackendRole {
  const upper = rawRole.trim().toUpperCase();
  if (upper === 'SUPERADMIN') return 'SUPERADMIN';
  if (upper === 'ADMIN') return 'ADMIN';
  if (upper === 'REVIEWER' || upper === 'ANALYST') return 'REVIEWER';
  return 'VIEWER';
}

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const derived = scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(password: string, storedHash: string | null): boolean {
  if (!storedHash || !storedHash.startsWith('scrypt$')) {
    return false;
  }
  const parts = storedHash.split('$');
  if (parts.length !== 3) return false;
  const [, salt, expectedHex] = parts;
  const actualBuf = scryptSync(password, salt, 64);
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  if (actualBuf.length !== expectedBuf.length) return false;
  return timingSafeEqual(actualBuf, expectedBuf);
}

export function hashRefreshToken(rawToken: string): string {
  return createHmac('sha256', getJwtSecret()).update(rawToken).digest('hex');
}

function base64UrlEncode(data: string | Buffer): string {
  return Buffer.from(data)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function base64UrlDecode(input: string): string {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((input.length + 3) % 4);
  return Buffer.from(padded, 'base64').toString('utf8');
}

export function signAccessToken(payload: { sub: string; role: BackendRole; orgId: string }): string {
  const now = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const claims: AccessTokenClaims = {
    sub: payload.sub,
    role: payload.role,
    orgId: payload.orgId,
    iat: now,
    exp: now + ACCESS_TOKEN_TTL_SECONDS,
  };
  const body = base64UrlEncode(JSON.stringify(claims));
  const sig = base64UrlEncode(
    createHmac('sha256', getJwtSecret()).update(`${header}.${body}`).digest(),
  );
  return `${header}.${body}.${sig}`;
}

export function verifyAccessToken(token: string): AccessTokenClaims | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [header, body, sig] = parts;
  const expectedSig = base64UrlEncode(
    createHmac('sha256', getJwtSecret()).update(`${header}.${body}`).digest(),
  );
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(base64UrlDecode(body)) as AccessTokenClaims;
    if (!parsed.sub || !parsed.exp || parsed.exp <= Math.floor(Date.now() / 1000)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}
