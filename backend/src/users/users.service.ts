import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Pool } from 'pg';
import { normalizeRole, type AccountStatus, type BackendRole } from '../auth/auth.crypto.js';
import { toPublicUserDto, type PublicUserDto } from '../auth/auth.service.js';
import { PG_POOL } from '../database/database.module.js';

interface UserRow {
  id: string;
  organization_id: string;
  display_name: string;
  email: string | null;
  password_hash: string | null;
  role: string;
  status: AccountStatus;
  organization_name: string | null;
  created_at: Date | string;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseReason(body: unknown, required = true): string | null {
  if (!isRecord(body)) {
    if (required) {
      throw new BadRequestException({ message: 'Reason body is required.', details: [] });
    }
    return null;
  }
  const unknown = Object.keys(body).filter((k) => k !== 'reason');
  if (unknown.length > 0) {
    throw new BadRequestException({
      message: 'Unexpected field(s) in request body.',
      details: unknown.map((field) => ({ field, message: 'Field is not allowed.' })),
    });
  }
  const reason = typeof body.reason === 'string' ? body.reason.trim() : '';
  if (required && (reason.length < 1 || reason.length > 500)) {
    throw new BadRequestException({
      message: 'Reason must be 1 to 500 characters.',
      details: [{ field: 'reason', message: 'Reason is required.' }],
    });
  }
  return reason || null;
}

@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);

  constructor(@Inject(PG_POOL) private readonly pool: Pool) {}

  private assertUuid(id: string): void {
    if (!UUID_RE.test(id)) {
      throw new BadRequestException({ message: 'Invalid user ID format.', details: [] });
    }
  }

  async listUsers(pageRaw?: string, limitRaw?: string): Promise<{
    data: PublicUserDto[];
    meta: { page: number; limit: number; total: number; totalPages: number };
  }> {
    const page = Math.max(1, Number.parseInt(pageRaw ?? '1', 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(limitRaw ?? '20', 10) || 20));
    const offset = (page - 1) * limit;

    const countRes = await this.pool.query<{ total: string }>(`SELECT COUNT(*)::text AS total FROM app_users`);
    const total = Number.parseInt(countRes.rows[0]?.total ?? '0', 10);
    const totalPages = Math.max(1, Math.ceil(total / limit));

    const { rows } = await this.pool.query<UserRow>(
      `SELECT id, organization_id, display_name, email, password_hash, role, status, organization_name, created_at
       FROM app_users
       ORDER BY created_at DESC, id ASC
       LIMIT $1 OFFSET $2`,
      [limit, offset],
    );

    return {
      data: rows.map(toPublicUserDto),
      meta: { page, limit, total, totalPages },
    };
  }

  async getUserById(id: string): Promise<PublicUserDto> {
    this.assertUuid(id);
    const { rows } = await this.pool.query<UserRow>(
      `SELECT id, organization_id, display_name, email, password_hash, role, status, organization_name, created_at
       FROM app_users
       WHERE id = $1
       LIMIT 1`,
      [id],
    );
    if (!rows[0]) {
      throw new NotFoundException('User not found.');
    }
    return toPublicUserDto(rows[0]);
  }

  async approveUser(id: string, actorId: string, body: unknown): Promise<PublicUserDto> {
    this.assertUuid(id);
    const reason = parseReason(body, true);
    const { rows } = await this.pool.query<UserRow>(
      `UPDATE app_users
       SET status = 'ACTIVE', role = 'VIEWER', is_active = true
       WHERE id = $1 AND status = 'PENDING'
       RETURNING id, organization_id, display_name, email, password_hash, role, status, organization_name, created_at`,
      [id],
    );
    if (!rows[0]) {
      await this.getUserById(id); // throws 404 if missing
      throw new ConflictException('Only PENDING accounts can be approved.');
    }
    this.logger.log(JSON.stringify({ event: 'USER_APPROVED', actorId, targetUserId: id, reason }));
    return toPublicUserDto(rows[0]);
  }

  async rejectUser(id: string, actorId: string, body: unknown): Promise<PublicUserDto> {
    this.assertUuid(id);
    const reason = parseReason(body, true);
    const { rows } = await this.pool.query<UserRow>(
      `UPDATE app_users
       SET status = 'REJECTED', is_active = false
       WHERE id = $1 AND status = 'PENDING'
       RETURNING id, organization_id, display_name, email, password_hash, role, status, organization_name, created_at`,
      [id],
    );
    if (!rows[0]) {
      await this.getUserById(id);
      throw new ConflictException('Only PENDING accounts can be rejected.');
    }
    this.logger.log(JSON.stringify({ event: 'USER_REJECTED', actorId, targetUserId: id, reason }));
    return toPublicUserDto(rows[0]);
  }

  async suspendUser(id: string, actorId: string, body: unknown): Promise<PublicUserDto> {
    this.assertUuid(id);
    if (id === actorId) {
      throw new ConflictException('Administrators cannot suspend their own account.');
    }
    const reason = parseReason(body, true);

    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const { rows } = await client.query<UserRow>(
        `UPDATE app_users
         SET status = 'SUSPENDED', is_active = false
         WHERE id = $1 AND status = 'ACTIVE'
         RETURNING id, organization_id, display_name, email, password_hash, role, status, organization_name, created_at`,
        [id],
      );
      if (!rows[0]) {
        await client.query('ROLLBACK');
        await this.getUserById(id);
        throw new ConflictException('Only ACTIVE accounts can be suspended.');
      }
      await client.query(
        `UPDATE auth_refresh_sessions SET revoked_at = now()
         WHERE user_id = $1 AND revoked_at IS NULL`,
        [id],
      );
      await client.query('COMMIT');
      this.logger.log(JSON.stringify({ event: 'USER_SUSPENDED', actorId, targetUserId: id, reason }));
      return toPublicUserDto(rows[0]);
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
  }

  async reactivateUser(id: string, actorId: string, body: unknown): Promise<PublicUserDto> {
    this.assertUuid(id);
    const reason = parseReason(body, true);
    const { rows } = await this.pool.query<UserRow>(
      `UPDATE app_users
       SET status = 'ACTIVE', is_active = true
       WHERE id = $1 AND status = 'SUSPENDED'
       RETURNING id, organization_id, display_name, email, password_hash, role, status, organization_name, created_at`,
      [id],
    );
    if (!rows[0]) {
      await this.getUserById(id);
      throw new ConflictException('Only SUSPENDED accounts can be reactivated.');
    }
    this.logger.log(JSON.stringify({ event: 'USER_REACTIVATED', actorId, targetUserId: id, reason }));
    return toPublicUserDto(rows[0]);
  }

  async changeUserRole(id: string, actorId: string, body: unknown): Promise<PublicUserDto> {
    this.assertUuid(id);
    if (!isRecord(body)) {
      throw new BadRequestException({ message: 'Request body must be a JSON object.', details: [] });
    }
    const unknown = Object.keys(body).filter((k) => k !== 'role' && k !== 'reason');
    if (unknown.length > 0) {
      throw new BadRequestException({
        message: 'Unexpected field(s) in request body.',
        details: unknown.map((field) => ({ field, message: 'Field is not allowed.' })),
      });
    }
    const rawRole = typeof body.role === 'string' ? body.role.trim().toUpperCase() : '';
    if (!['SUPERADMIN', 'ADMIN', 'REVIEWER', 'VIEWER'].includes(rawRole)) {
      throw new BadRequestException({
        message: 'Role must be SUPERADMIN, ADMIN, REVIEWER, or VIEWER.',
        details: [{ field: 'role', message: 'Invalid role.' }],
      });
    }
    const nextRole = rawRole as BackendRole;
    const target = await this.getUserById(id);

    if ((target.role === 'SUPERADMIN' || target.role === 'ADMIN') && nextRole !== 'SUPERADMIN' && nextRole !== 'ADMIN') {
      const adminsRes = await this.pool.query<{ cnt: string }>(
        `SELECT COUNT(*)::text AS cnt FROM app_users WHERE upper(role) IN ('SUPERADMIN', 'ADMIN') AND status = 'ACTIVE'`,
      );
      if (Number.parseInt(adminsRes.rows[0]?.cnt ?? '0', 10) <= 1) {
        throw new ConflictException('Cannot demote the last active ADMIN/SUPERADMIN.');
      }
    }

    const { rows } = await this.pool.query<UserRow>(
      `UPDATE app_users
       SET role = $2
       WHERE id = $1
       RETURNING id, organization_id, display_name, email, password_hash, role, status, organization_name, created_at`,
      [id, normalizeRole(nextRole)],
    );
    this.logger.log(
      JSON.stringify({
        event: 'USER_ROLE_CHANGED',
        actorId,
        targetUserId: id,
        fromRole: target.role,
        toRole: nextRole,
      }),
    );
    return toPublicUserDto(rows[0]);
  }
}
