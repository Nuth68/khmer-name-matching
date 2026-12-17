import { describe, expect, it } from 'vitest';
import {
  hashPassword,
  normalizeRole,
  signAccessToken,
  verifyAccessToken,
  verifyPassword,
} from './auth.crypto.js';

describe('auth.crypto', () => {
  it('hashes and verifies passwords using scrypt', () => {
    const hash = hashPassword('StrongPassword123!');
    expect(hash.startsWith('scrypt$')).toBe(true);
    expect(verifyPassword('StrongPassword123!', hash)).toBe(true);
    expect(verifyPassword('WrongPassword123!', hash)).toBe(false);
    expect(verifyPassword('StrongPassword123!', null)).toBe(false);
  });

  it('signs and verifies HS256 access tokens', () => {
    const token = signAccessToken({ sub: 'user-1', role: 'ADMIN', orgId: 'org-1' });
    const claims = verifyAccessToken(token);
    expect(claims).not.toBeNull();
    expect(claims?.sub).toBe('user-1');
    expect(claims?.role).toBe('ADMIN');
    expect(verifyAccessToken(`${token}tampered`)).toBeNull();
  });

  it('normalizes legacy and v1 roles', () => {
    expect(normalizeRole('superadmin')).toBe('SUPERADMIN');
    expect(normalizeRole('admin')).toBe('ADMIN');
    expect(normalizeRole('REVIEWER')).toBe('REVIEWER');
    expect(normalizeRole('analyst')).toBe('REVIEWER');
    expect(normalizeRole('viewer')).toBe('VIEWER');
  });
});
