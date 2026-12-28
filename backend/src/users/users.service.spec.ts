import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { ROLES_KEY } from '../auth/roles.decorator.js';
import { verifyPassword } from '../auth/auth.crypto.js';
import { describe, expect, it, vi } from 'vitest';
import type { Pool } from 'pg';
import { UsersController } from './users.controller.js';
import { UsersService } from './users.service.js';

describe('Signed-in profile update', () => {
  const id = '11111111-1111-4111-8111-111111111111';

  it('updates only the authenticated account in its organization without changing its role', async () => {
    const query = vi.fn().mockImplementation(async (_sql: string, params: unknown[]) => ({ rows: [{
      id, organization_id: params[1], display_name: params[2], email: params[3],
      role: 'SUPERADMIN', status: 'ACTIVE', organization_name: 'Registry',
      created_at: '2026-12-23T00:00:00Z', job_title: params[4], phone_number: params[5],
    }] }));
    const service = new UsersService({ query } as unknown as Pool);
    const result = await service.updateOwnProfile(id, 'org-1', {
      fullName: ' Sok Dara ', email: 'SOK@example.org', jobTitle: 'Administrator', phone: '+855 12 345 678',
    });

    expect(result).toMatchObject({ fullName: 'Sok Dara', email: 'sok@example.org', role: 'SUPERADMIN', jobTitle: 'Administrator', phone: '+855 12 345 678' });
    expect(query.mock.calls[0][0]).toContain("WHERE id = $1 AND organization_id = $2 AND status = 'ACTIVE'");
    expect(query.mock.calls[0][1]).toEqual([id, 'org-1', 'Sok Dara', 'sok@example.org', 'Administrator', '+855 12 345 678']);
  });

  it('rejects role changes and duplicate email addresses', async () => {
    const query = vi.fn().mockRejectedValue({ code: '23505' });
    const service = new UsersService({ query } as unknown as Pool);
    const profile = { fullName: 'Sok Dara', email: 'sok@example.org', jobTitle: '', phone: '' };
    await expect(service.updateOwnProfile(id, 'org-1', { ...profile, role: 'ADMIN' })).rejects.toThrow(BadRequestException);
    await expect(service.updateOwnProfile(id, 'org-1', profile)).rejects.toThrow(ConflictException);
  });
});

describe('Super Admin account creation', () => {
  const pngDataUrl = 'data:image/png;base64,iVBORw0KGgo=';
  it('restricts the create route to Super Admin', () => {
    expect(Reflect.getMetadata(ROLES_KEY, UsersController.prototype.create)).toEqual(['SUPERADMIN']);
  });

  it('creates an active account with a hashed password', async () => {
    const query = vi.fn().mockImplementation(async (_sql: string, params: unknown[]) => ({
      rows: [{
        id: 'new-user', organization_id: params[0], display_name: params[1], email: params[2],
        password_hash: params[3], role: params[4], status: 'ACTIVE', organization_name: null,
        created_at: '2026-12-23T00:00:00Z',
      }],
    }));
    const service = new UsersService({ query } as unknown as Pool);
    const result = await service.createUser({
      fullName: '  Sok   Dara ', email: 'SOK@example.org', password: 'StrongPassword123!', role: 'ADMIN',
    }, 'org-1', 'superadmin-1');

    expect(result.fullName).toBe('Sok Dara');
    expect(result.email).toBe('sok@example.org');
    expect(result.role).toBe('ADMIN');
    expect(query.mock.calls[0][1][0]).toBe('org-1');
    expect(verifyPassword('StrongPassword123!', query.mock.calls[0][1][3])).toBe(true);
  });

  it('rejects invalid roles and duplicate email', async () => {
    const query = vi.fn().mockResolvedValue({ rows: [] });
    const service = new UsersService({ query } as unknown as Pool);
    const input = { fullName: 'Sok Dara', email: 'sok@example.org', password: 'StrongPassword123!', role: 'ADMIN' };
    await expect(service.createUser({ ...input, role: 'SUPERADMIN' }, 'org-1', 'actor')).rejects.toThrow(BadRequestException);
    await expect(service.createUser(input, 'org-1', 'actor')).rejects.toThrow(ConflictException);
  });

  it('stores a valid profile image and rejects mismatched image content', async () => {
    const query = vi.fn().mockImplementation(async (_sql: string, params: unknown[]) => ({
      rows: [{
        id: 'new-user', organization_id: params[0], display_name: params[1], email: params[2],
        password_hash: params[3], role: params[4], status: 'ACTIVE', organization_name: null,
        created_at: '2026-12-23T00:00:00Z', profile_image_data_url: params[5],
      }],
    }));
    const service = new UsersService({ query } as unknown as Pool);
    const input = { fullName: 'Sok Dara', email: 'sok@example.org', password: 'StrongPassword123!', role: 'ADMIN' };
    const result = await service.createUser({ ...input, profileImageDataUrl: pngDataUrl }, 'org-1', 'actor');

    expect(result.profileImageDataUrl).toBe(pngDataUrl);
    expect(query.mock.calls[0][1][5]).toBe(pngDataUrl);
    await expect(service.createUser({ ...input, profileImageDataUrl: 'data:image/jpeg;base64,iVBORw0KGgo=' }, 'org-1', 'actor'))
      .rejects.toThrow(BadRequestException);
  });
});

describe('User directory', () => {
  it('applies search, role and status filters to count and page queries', async () => {
    const query = vi.fn()
      .mockResolvedValueOnce({ rows: [{ total: '11' }] })
      .mockResolvedValueOnce({ rows: [{
        id: 'user-1', organization_id: 'org-1', display_name: 'Sok Dara',
        email: 'sok@example.org', password_hash: null, role: 'ADMIN',
        status: 'ACTIVE', organization_name: null, created_at: '2026-12-23T00:00:00Z',
      }] });
    const service = new UsersService({ query } as unknown as Pool);

    const result = await service.listUsers('2', '10', 'Sok', 'ADMIN', 'ACTIVE');

    expect(result.meta).toEqual({ page: 2, limit: 10, total: 11, totalPages: 2 });
    expect(result.data[0]?.fullName).toBe('Sok Dara');
    expect(query.mock.calls[0][0]).toContain('display_name ILIKE $1');
    expect(query.mock.calls[0][0]).toContain('upper(role) = $2');
    expect(query.mock.calls[0][0]).toContain('status = $3');
    expect(query.mock.calls[0][0]).toContain('deleted_at IS NULL');
    expect(query.mock.calls[0][1]).toEqual(['%Sok%', 'ADMIN', 'ACTIVE']);
    expect(query.mock.calls[1][0]).toContain('LIMIT $4 OFFSET $5');
    expect(query.mock.calls[1][1]).toEqual(['%Sok%', 'ADMIN', 'ACTIVE', 10, 10]);
  });
});

describe('Super Admin user management', () => {
  const existingUser = {
    id: '11111111-1111-4111-8111-111111111111', organization_id: 'org-1',
    display_name: 'Sok Dara', email: 'sok@example.org', password_hash: null,
    role: 'ADMIN', status: 'ACTIVE', organization_name: null,
    created_at: '2026-12-23T00:00:00Z',
  };

  it('restricts edit and delete routes to Super Admin', () => {
    expect(Reflect.getMetadata(ROLES_KEY, UsersController.prototype.update)).toEqual(['SUPERADMIN']);
    expect(Reflect.getMetadata(ROLES_KEY, UsersController.prototype.remove)).toEqual(['SUPERADMIN']);
  });

  it('edits name, email and role while rejecting protected accounts', async () => {
    const query = vi.fn().mockResolvedValueOnce({ rows: [existingUser] }).mockResolvedValueOnce({
      rows: [{ ...existingUser, display_name: 'Sok Chan', email: 'chan@example.org', role: 'REVIEWER' }],
    });
    const service = new UsersService({ query } as unknown as Pool);
    const result = await service.updateUser(existingUser.id, {
      fullName: '  Sok   Chan  ', email: 'CHAN@example.org', role: 'REVIEWER',
    }, 'actor-1');

    expect(result.fullName).toBe('Sok Chan');
    expect(result.email).toBe('chan@example.org');
    expect(query.mock.calls[1][1]).toEqual([existingUser.id, 'Sok Chan', 'chan@example.org', 'REVIEWER']);
    expect(query.mock.calls[1][0]).toContain('deleted_at IS NULL');

    await expect(service.updateUser(existingUser.id, {
      fullName: 'Sok Chan', email: 'chan@example.org', role: 'SUPERADMIN',
    }, 'actor-1')).rejects.toThrow(BadRequestException);

    const protectedService = new UsersService({
      query: vi.fn().mockResolvedValue({ rows: [{ ...existingUser, role: 'SUPERADMIN' }] }),
    } as unknown as Pool);
    await expect(protectedService.updateUser(existingUser.id, {
      fullName: 'Sok Chan', email: 'chan@example.org', role: 'ADMIN',
    }, 'actor-1')).rejects.toThrow(ConflictException);
  });

  it('updates an optional password and revokes refresh sessions atomically', async () => {
    const query = vi.fn().mockResolvedValue({ rows: [existingUser] });
    const clientQuery = vi.fn().mockImplementation(async (sql: string, params?: unknown[]) => ({
      rows: sql.includes('UPDATE app_users') ? [{ ...existingUser, password_hash: params?.[4] }] : [],
    }));
    const release = vi.fn();
    const service = new UsersService({
      query,
      connect: vi.fn().mockResolvedValue({ query: clientQuery, release }),
    } as unknown as Pool);

    await service.updateUser(existingUser.id, {
      fullName: existingUser.display_name,
      email: existingUser.email,
      role: existingUser.role,
      password: 'NewStrongPassword123!',
    }, 'actor-1');

    expect(verifyPassword('NewStrongPassword123!', clientQuery.mock.calls[1][1][4])).toBe(true);
    expect(clientQuery.mock.calls.map(([sql]: [string]) => sql.trim().split(/\s+/)[0])).toEqual([
      'BEGIN', 'UPDATE', 'UPDATE', 'COMMIT',
    ]);
    expect(clientQuery.mock.calls[2][0]).toContain('auth_refresh_sessions');
    expect(release).toHaveBeenCalledOnce();

    await expect(service.updateUser(existingUser.id, {
      fullName: existingUser.display_name,
      email: existingUser.email,
      role: existingUser.role,
      password: 'short',
    }, 'actor-1')).rejects.toThrow(BadRequestException);
  });

  it('updates and clears a profile image without changing the password', async () => {
    const query = vi.fn().mockResolvedValueOnce({ rows: [existingUser] }).mockImplementationOnce(async (_sql: string, params: unknown[]) => ({
      rows: [{ ...existingUser, profile_image_data_url: params[4] }],
    })).mockResolvedValueOnce({ rows: [existingUser] }).mockImplementationOnce(async (_sql: string, params: unknown[]) => ({
      rows: [{ ...existingUser, profile_image_data_url: params[4] }],
    }));
    const service = new UsersService({ query } as unknown as Pool);
    const input = { fullName: existingUser.display_name, email: existingUser.email, role: existingUser.role };
    const photo = 'data:image/png;base64,iVBORw0KGgo=';

    const updated = await service.updateUser(existingUser.id, { ...input, profileImageDataUrl: photo }, 'actor');
    expect(updated.profileImageDataUrl).toBe(photo);
    expect(query.mock.calls[1][1][4]).toBe(photo);
    const cleared = await service.updateUser(existingUser.id, { ...input, profileImageDataUrl: null }, 'actor');
    expect(cleared.profileImageDataUrl).toBeNull();
    expect(query.mock.calls[3][1][4]).toBeNull();
  });

  it('hides a deleted user and revokes sessions in one transaction', async () => {
    const query = vi.fn().mockImplementation(async (sql: string) =>
      sql.includes('SELECT role') ? { rows: [{ role: 'ADMIN' }] } : { rows: [] });
    const release = vi.fn();
    const service = new UsersService({ connect: vi.fn().mockResolvedValue({ query, release }) } as unknown as Pool);

    await expect(service.deleteUser(existingUser.id, 'actor-1')).resolves.toEqual({ id: existingUser.id });
    expect(query.mock.calls.map(([sql]: [string]) => sql.trim().split(/\s+/)[0])).toEqual([
      'BEGIN', 'SELECT', 'UPDATE', 'UPDATE', 'COMMIT',
    ]);
    expect(query.mock.calls[2][0]).toContain('deleted_at = now()');
    expect(query.mock.calls[3][0]).toContain('auth_refresh_sessions');
    expect(release).toHaveBeenCalledOnce();
  });

  it('blocks self-deletion and missing users', async () => {
    const query = vi.fn().mockImplementation(async (sql: string) =>
      sql.includes('SELECT role') ? { rows: [] } : { rows: [] });
    const release = vi.fn();
    const service = new UsersService({ connect: vi.fn().mockResolvedValue({ query, release }) } as unknown as Pool);
    await expect(service.deleteUser(existingUser.id, existingUser.id)).rejects.toThrow(ConflictException);
    await expect(service.deleteUser(existingUser.id, 'actor-1')).rejects.toThrow(NotFoundException);
    expect(query.mock.calls.some(([sql]: [string]) => sql === 'ROLLBACK')).toBe(true);
    expect(release).toHaveBeenCalledOnce();
  });

  it('does not delete a Super Admin account', async () => {
    const query = vi.fn().mockImplementation(async (sql: string) =>
      sql.includes('SELECT role') ? { rows: [{ role: 'SUPERADMIN' }] } : { rows: [] });
    const release = vi.fn();
    const service = new UsersService({ connect: vi.fn().mockResolvedValue({ query, release }) } as unknown as Pool);

    await expect(service.deleteUser(existingUser.id, 'actor-1')).rejects.toThrow(ConflictException);
    expect(query.mock.calls.some(([sql]: [string]) => sql.includes('SET deleted_at'))).toBe(false);
    expect(release).toHaveBeenCalledOnce();
  });
});
