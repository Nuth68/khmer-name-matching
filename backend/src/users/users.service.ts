import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Pool } from 'pg';
import { hashPassword, normalizeRole, type AccountStatus, type BackendRole } from '../auth/auth.crypto.js';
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
  profile_image_data_url?: string | null;
  job_title?: string | null;
  phone_number?: string | null;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseProfileImage(value: unknown): string | null {
  if (value === null) return null;
  if (typeof value !== 'string') throw new BadRequestException('Profile image must be a PNG, JPEG, or WebP image.');
  const match = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
  if (!match) throw new BadRequestException('Profile image must be a PNG, JPEG, or WebP image.');
  const bytes = Buffer.from(match[2], 'base64');
  if (bytes.length === 0 || bytes.length > 2 * 1024 * 1024 || bytes.toString('base64') !== match[2]) {
    throw new BadRequestException('Profile image must be 2 MB or smaller.');
  }
  const isPng = bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  const isJpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const isWebp = bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP';
  if (!(match[1] === 'png' && isPng || match[1] === 'jpeg' && isJpeg || match[1] === 'webp' && isWebp)) {
    throw new BadRequestException('Profile image content does not match its type.');
  }
  return value;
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

  async updateOwnProfile(id: string, organizationId: string, body: unknown): Promise<PublicUserDto> {
    this.assertUuid(id);
    if (!isRecord(body)) throw new BadRequestException('Request body must be a JSON object.');
    const allowed = new Set(['fullName', 'email', 'jobTitle', 'phone', 'profileImageDataUrl']);
    if (Object.keys(body).some((field) => !allowed.has(field))) {
      throw new BadRequestException('Unexpected field(s) in request body.');
    }

    const fullName = typeof body.fullName === 'string' ? body.fullName.trim().replace(/\s+/gu, ' ') : '';
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const jobTitle = typeof body.jobTitle === 'string' ? body.jobTitle.trim() : '';
    const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
    const hasProfileImage = Object.prototype.hasOwnProperty.call(body, 'profileImageDataUrl');
    const profileImageDataUrl = hasProfileImage ? parseProfileImage(body.profileImageDataUrl) : null;

    if (!fullName || Array.from(fullName).length > 120 || /[<>\p{Cc}]/u.test(fullName)) {
      throw new BadRequestException('Full name must be 1 to 120 characters without markup or control characters.');
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
      throw new BadRequestException('A valid email address is required.');
    }
    if (jobTitle.length > 120 || /[<>\p{Cc}]/u.test(jobTitle)) {
      throw new BadRequestException('Job title must be 120 characters or fewer without markup or control characters.');
    }
    if (phone.length > 32 || /[^+\d\s().-]/u.test(phone)) {
      throw new BadRequestException('Phone number must be 32 characters or fewer and contain only phone characters.');
    }

    try {
      const { rows } = await this.pool.query<UserRow>(
        `UPDATE app_users
         SET display_name = $3, email = $4, job_title = $5, phone_number = $6
             ${hasProfileImage ? ', profile_image_data_url = $7' : ''}
         WHERE id = $1 AND organization_id = $2 AND status = 'ACTIVE' AND deleted_at IS NULL
         RETURNING id, organization_id, display_name, email, password_hash, role, status,
                   COALESCE(organization_name, (SELECT display_name FROM organizations WHERE id = app_users.organization_id)) AS organization_name,
                   created_at, profile_image_data_url, job_title, phone_number`,
        [id, organizationId, fullName, email, jobTitle || null, phone || null,
          ...(hasProfileImage ? [profileImageDataUrl] : [])],
      );
      if (!rows[0]) throw new NotFoundException('Active account not found.');
      this.logger.log(JSON.stringify({ event: 'USER_PROFILE_UPDATED', userId: id }));
      return toPublicUserDto(rows[0]);
    } catch (error) {
      if (isRecord(error) && error.code === '23505') {
        throw new ConflictException('An account with this email already exists.');
      }
      throw error;
    }
  }

  async createUser(body: unknown, organizationId: string, actorId: string): Promise<PublicUserDto> {
    if (!isRecord(body)) {
      throw new BadRequestException({ message: 'Request body must be a JSON object.', details: [] });
    }
    const allowed = new Set(['fullName', 'email', 'password', 'role', 'profileImageDataUrl']);
    const unknown = Object.keys(body).filter((field) => !allowed.has(field));
    if (unknown.length > 0) {
      throw new BadRequestException({ message: 'Unexpected field(s) in request body.', details: unknown.map((field) => ({ field, message: 'Field is not allowed.' })) });
    }
    const fullName = typeof body.fullName === 'string' ? body.fullName.trim().replace(/\s+/gu, ' ') : '';
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    const role = typeof body.role === 'string' ? body.role.trim().toUpperCase() : '';
    const profileImageDataUrl = body.profileImageDataUrl === undefined ? null : parseProfileImage(body.profileImageDataUrl);
    if (!fullName || Array.from(fullName).length > 120 || /[<>\p{Cc}]/u.test(fullName)) {
      throw new BadRequestException('Full name must be 1 to 120 characters without markup or control characters.');
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
      throw new BadRequestException('A valid email address is required.');
    }
    if (password.length < 12 || password.length > 128) {
      throw new BadRequestException('Password must be 12 to 128 characters.');
    }
    if (!['ADMIN', 'REVIEWER', 'VIEWER'].includes(role)) {
      throw new BadRequestException('Role must be ADMIN, REVIEWER, or VIEWER.');
    }

    const { rows } = await this.pool.query<UserRow>(
      `INSERT INTO app_users (organization_id, display_name, email, password_hash, role, status, is_active, profile_image_data_url)
       VALUES ($1, $2, $3, $4, $5, 'ACTIVE', true, $6)
       ON CONFLICT DO NOTHING
       RETURNING id, organization_id, display_name, email, password_hash, role, status, organization_name, created_at, profile_image_data_url`,
      [organizationId, fullName, email, hashPassword(password), role, profileImageDataUrl],
    );
    if (!rows[0]) throw new ConflictException('An account with this email already exists.');
    this.logger.log(JSON.stringify({ event: 'USER_CREATED', actorId, targetUserId: rows[0].id, role }));
    return toPublicUserDto(rows[0]);
  }

  async updateUser(id: string, body: unknown, actorId: string): Promise<PublicUserDto> {
    this.assertUuid(id);
    if (!isRecord(body)) throw new BadRequestException('Request body must be a JSON object.');
    const unknown = Object.keys(body).filter((field) => !['fullName', 'email', 'role', 'password', 'profileImageDataUrl'].includes(field));
    if (unknown.length) throw new BadRequestException('Unexpected field(s) in request body.');
    const fullName = typeof body.fullName === 'string' ? body.fullName.trim().replace(/\s+/gu, ' ') : '';
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const role = typeof body.role === 'string' ? body.role.trim().toUpperCase() : '';
    const password = body.password;
    const hasProfileImage = Object.prototype.hasOwnProperty.call(body, 'profileImageDataUrl');
    const profileImageDataUrl = hasProfileImage ? parseProfileImage(body.profileImageDataUrl) : null;
    if (!fullName || Array.from(fullName).length > 120 || /[<>\p{Cc}]/u.test(fullName)) {
      throw new BadRequestException('Full name must be 1 to 120 characters without markup or control characters.');
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
      throw new BadRequestException('A valid email address is required.');
    }
    if (!['ADMIN', 'REVIEWER', 'VIEWER'].includes(role)) {
      throw new BadRequestException('Role must be ADMIN, REVIEWER, or VIEWER.');
    }
    if (password !== undefined && (typeof password !== 'string' || password.length < 12 || password.length > 128)) {
      throw new BadRequestException('Password must be 12 to 128 characters.');
    }
    const target = await this.getUserById(id);
    if (target.role === 'SUPERADMIN') throw new ConflictException('Super Admin accounts cannot be edited here.');
    try {
      if (typeof password === 'string') {
        const client = await this.pool.connect();
        try {
          await client.query('BEGIN');
          const { rows } = await client.query<UserRow>(
            `UPDATE app_users SET display_name = $2, email = $3, role = $4, password_hash = $5${hasProfileImage ? ', profile_image_data_url = $6' : ''}
             WHERE id = $1 AND deleted_at IS NULL AND upper(role) <> 'SUPERADMIN'
             RETURNING id, organization_id, display_name, email, password_hash, role, status, organization_name, created_at, profile_image_data_url`,
            [id, fullName, email, role, hashPassword(password), ...(hasProfileImage ? [profileImageDataUrl] : [])],
          );
          if (!rows[0]) throw new ConflictException('This account can no longer be edited.');
          await client.query(
            `UPDATE auth_refresh_sessions SET revoked_at = now()
             WHERE user_id = $1 AND revoked_at IS NULL`,
            [id],
          );
          await client.query('COMMIT');
          this.logger.log(JSON.stringify({ event: 'USER_UPDATED', actorId, targetUserId: id, role, passwordChanged: true }));
          return toPublicUserDto(rows[0]);
        } catch (error) {
          await client.query('ROLLBACK').catch(() => undefined);
          throw error;
        } finally {
          client.release();
        }
      }
      const { rows } = await this.pool.query<UserRow>(
        `UPDATE app_users SET display_name = $2, email = $3, role = $4${hasProfileImage ? ', profile_image_data_url = $5' : ''}
         WHERE id = $1 AND deleted_at IS NULL AND upper(role) <> 'SUPERADMIN'
         RETURNING id, organization_id, display_name, email, password_hash, role, status, organization_name, created_at, profile_image_data_url`,
        [id, fullName, email, role, ...(hasProfileImage ? [profileImageDataUrl] : [])],
      );
      if (!rows[0]) throw new ConflictException('This account can no longer be edited.');
      this.logger.log(JSON.stringify({ event: 'USER_UPDATED', actorId, targetUserId: id, role }));
      return toPublicUserDto(rows[0]);
    } catch (error) {
      if (isRecord(error) && error.code === '23505') {
        throw new ConflictException('An account with this email already exists.');
      }
      throw error;
    }
  }

  async deleteUser(id: string, actorId: string): Promise<{ id: string }> {
    this.assertUuid(id);
    if (id === actorId) throw new ConflictException('You cannot delete your own account.');
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const { rows } = await client.query<{ role: string }>(
        `SELECT role FROM app_users WHERE id = $1 AND deleted_at IS NULL FOR UPDATE`,
        [id],
      );
      if (!rows[0]) throw new NotFoundException('User not found.');
      if (normalizeRole(rows[0].role) === 'SUPERADMIN') {
        throw new ConflictException('Super Admin accounts cannot be deleted.');
      }
      await client.query(
        `UPDATE app_users
         SET deleted_at = now(), status = 'SUSPENDED', is_active = false,
             email = NULL, password_hash = NULL
         WHERE id = $1`,
        [id],
      );
      await client.query(
        `UPDATE auth_refresh_sessions SET revoked_at = now()
         WHERE user_id = $1 AND revoked_at IS NULL`,
        [id],
      );
      await client.query('COMMIT');
      this.logger.log(JSON.stringify({ event: 'USER_DELETED', actorId, targetUserId: id }));
      return { id };
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  }

  async listUsers(pageRaw?: string, limitRaw?: string, searchRaw?: string, roleRaw?: string, statusRaw?: string): Promise<{
    data: PublicUserDto[];
    meta: { page: number; limit: number; total: number; totalPages: number };
  }> {
    const page = Math.max(1, Number.parseInt(pageRaw ?? '1', 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(limitRaw ?? '20', 10) || 20));
    const offset = (page - 1) * limit;

    const search = searchRaw?.trim() ?? '';
    const role = roleRaw?.trim().toUpperCase() ?? '';
    const status = statusRaw?.trim().toUpperCase() ?? '';
    if (search.length > 120) throw new BadRequestException('Search must be 120 characters or fewer.');
    if (role && !['SUPERADMIN', 'ADMIN', 'REVIEWER', 'VIEWER'].includes(role)) {
      throw new BadRequestException('Invalid role filter.');
    }
    if (status && !['PENDING', 'ACTIVE', 'REJECTED', 'SUSPENDED'].includes(status)) {
      throw new BadRequestException('Invalid status filter.');
    }

    const filters: string[] = [];
    const params: string[] = [];
    if (search) {
      params.push(`%${search.replace(/[\\%_]/g, '\\$&')}%`);
      filters.push(`(display_name ILIKE $${params.length} ESCAPE '\\' OR email ILIKE $${params.length} ESCAPE '\\' OR id::text ILIKE $${params.length} ESCAPE '\\')`);
    }
    if (role) {
      params.push(role);
      filters.push(`upper(role) = $${params.length}`);
    }
    if (status) {
      params.push(status);
      filters.push(`status = $${params.length}`);
    }
    const where = ` WHERE deleted_at IS NULL${filters.length ? ` AND ${filters.join(' AND ')}` : ''}`;

    const countRes = await this.pool.query<{ total: string }>(
      `SELECT COUNT(*)::text AS total FROM app_users${where}`,
      params,
    );
    const total = Number.parseInt(countRes.rows[0]?.total ?? '0', 10);
    const totalPages = Math.max(1, Math.ceil(total / limit));

    const { rows } = await this.pool.query<UserRow>(
      `SELECT id, organization_id, display_name, email, password_hash, role, status, organization_name, created_at, profile_image_data_url
       FROM app_users${where}
       ORDER BY created_at DESC, id ASC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, limit, offset],
    );

    return {
      data: rows.map(toPublicUserDto),
      meta: { page, limit, total, totalPages },
    };
  }

  async getUserById(id: string): Promise<PublicUserDto> {
    this.assertUuid(id);
    const { rows } = await this.pool.query<UserRow>(
      `SELECT id, organization_id, display_name, email, password_hash, role, status, organization_name, created_at, profile_image_data_url
       FROM app_users
       WHERE id = $1 AND deleted_at IS NULL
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
       WHERE id = $1 AND status = 'PENDING' AND deleted_at IS NULL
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
       WHERE id = $1 AND status = 'PENDING' AND deleted_at IS NULL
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
         WHERE id = $1 AND status = 'ACTIVE' AND deleted_at IS NULL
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
       WHERE id = $1 AND status = 'SUSPENDED' AND deleted_at IS NULL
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
       WHERE id = $1 AND deleted_at IS NULL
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
