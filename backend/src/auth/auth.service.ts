import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { randomBytes, randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { PG_POOL } from '../database/database.module.js';
import {
  ACCESS_TOKEN_TTL_SECONDS,
  REFRESH_TOKEN_TTL_DAYS,
  hashRefreshToken,
  normalizeRole,
  signAccessToken,
  verifyPassword,
  type AccountStatus,
  type BackendRole,
} from './auth.crypto.js';

export interface PublicUserDto {
  id: string;
  fullName: string;
  email: string;
  role: BackendRole;
  status: AccountStatus;
  createdAt: string;
  organization: string | null;
  profileImageDataUrl: string | null;
  jobTitle: string | null;
  phone: string | null;
}

interface UserDbRow {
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

interface SessionDbRow {
  id: string;
  user_id: string;
  family_id: string;
  expires_at: Date | string;
  revoked_at: Date | string | null;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ALLOWED_LOGIN_FIELDS = new Set(['email', 'password']);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function toPublicUserDto(row: UserDbRow): PublicUserDto {
  return {
    id: row.id,
    fullName: row.display_name,
    email: row.email ?? '',
    role: normalizeRole(row.role),
    status: row.status,
    createdAt:
      row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
    organization: row.organization_name,
    profileImageDataUrl: row.profile_image_data_url ?? null,
    jobTitle: row.job_title ?? null,
    phone: row.phone_number ?? null,
  };
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(@Inject(PG_POOL) private readonly pool: Pool) {}

  async login(body: unknown): Promise<{
    accessToken: string;
    expiresIn: number;
    user: PublicUserDto;
    refreshToken: string;
  }> {
    if (!isRecord(body)) {
      throw new BadRequestException({ message: 'Request body must be a JSON object.', details: [] });
    }
    const unknown = Object.keys(body).filter((k) => !ALLOWED_LOGIN_FIELDS.has(k));
    if (unknown.length > 0) {
      throw new BadRequestException({
        message: 'Invalid login input.',
        details: unknown.map((field) => ({ field, message: 'Field is not allowed.' })),
      });
    }

    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    if (!EMAIL_RE.test(email) || !password) {
      throw new BadRequestException({
        message: 'Email and password are required.',
        details: [],
      });
    }

    const { rows } = await this.pool.query<UserDbRow>(
      `SELECT id, organization_id, display_name, email, password_hash, role, status,
              COALESCE(organization_name, (SELECT display_name FROM organizations WHERE id = app_users.organization_id)) AS organization_name,
              created_at, profile_image_data_url, job_title, phone_number
       FROM app_users
       WHERE lower(email) = $1
       LIMIT 1`,
      [email],
    );
    const user = rows[0];

    if (!user || !verifyPassword(password, user.password_hash)) {
      this.logger.warn(JSON.stringify({ event: 'AUTH_LOGIN_FAILURE', outcome: 'INVALID_CREDENTIALS' }));
      throw new UnauthorizedException('Invalid email or password.');
    }

    if (user.status === 'PENDING') {
      throw new ForbiddenException('Your account is pending Admin approval.');
    }
    if (user.status === 'REJECTED') {
      throw new ForbiddenException('Your registration request was rejected.');
    }
    if (user.status === 'SUSPENDED') {
      throw new ForbiddenException('Your account has been suspended.');
    }

    const role = normalizeRole(user.role);
    const accessToken = signAccessToken({ sub: user.id, role, orgId: user.organization_id });
    const refreshToken = randomBytes(32).toString('hex');
    const tokenHash = hashRefreshToken(refreshToken);
    const familyId = randomUUID();

    await this.pool.query(
      `INSERT INTO auth_refresh_sessions (user_id, family_id, token_hash, expires_at)
       VALUES ($1, $2, $3, now() + ($4 || ' days')::interval)`,
      [user.id, familyId, tokenHash, String(REFRESH_TOKEN_TTL_DAYS)],
    );

    this.logger.log(JSON.stringify({ event: 'AUTH_LOGIN_SUCCESS', userId: user.id, role }));
    return {
      accessToken,
      expiresIn: ACCESS_TOKEN_TTL_SECONDS,
      user: toPublicUserDto(user),
      refreshToken,
    };
  }

  async refresh(rawRefreshToken: string | undefined): Promise<{
    accessToken: string;
    expiresIn: number;
    user: PublicUserDto;
    refreshToken: string;
  }> {
    if (!rawRefreshToken) {
      throw new UnauthorizedException('Missing refresh session.');
    }
    const tokenHash = hashRefreshToken(rawRefreshToken);
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const found = await client.query<SessionDbRow>(
        `SELECT id, user_id, family_id, expires_at, revoked_at
         FROM auth_refresh_sessions
         WHERE token_hash = $1
         FOR UPDATE`,
        [tokenHash],
      );
      const session = found.rows[0];
      if (!session) {
        await client.query('ROLLBACK');
        throw new UnauthorizedException('Invalid refresh session.');
      }

      if (session.revoked_at !== null) {
        // Reuse detected: revoke entire session family
        await client.query(
          `UPDATE auth_refresh_sessions SET revoked_at = now()
           WHERE family_id = $1 AND revoked_at IS NULL`,
          [session.family_id],
        );
        await client.query('COMMIT');
        this.logger.warn(JSON.stringify({ event: 'AUTH_REFRESH_REUSE_DETECTED', userId: session.user_id }));
        throw new UnauthorizedException('Refresh session has been revoked.');
      }

      if (new Date(session.expires_at).getTime() <= Date.now()) {
        await client.query('ROLLBACK');
        throw new UnauthorizedException('Refresh session has expired.');
      }

      const userRes = await client.query<UserDbRow>(
        `SELECT id, organization_id, display_name, email, password_hash, role, status,
                COALESCE(organization_name, (SELECT display_name FROM organizations WHERE id = app_users.organization_id)) AS organization_name,
                created_at, profile_image_data_url, job_title, phone_number
         FROM app_users
         WHERE id = $1
         LIMIT 1`,
        [session.user_id],
      );
      const user = userRes.rows[0];
      if (!user || user.status !== 'ACTIVE') {
        await client.query(
          `UPDATE auth_refresh_sessions SET revoked_at = now() WHERE family_id = $1 AND revoked_at IS NULL`,
          [session.family_id],
        );
        await client.query('COMMIT');
        throw new UnauthorizedException('Account is no longer active.');
      }

      const nextRefresh = randomBytes(32).toString('hex');
      const nextHash = hashRefreshToken(nextRefresh);
      const inserted = await client.query<{ id: string }>(
        `INSERT INTO auth_refresh_sessions (user_id, family_id, token_hash, expires_at)
         VALUES ($1, $2, $3, now() + ($4 || ' days')::interval)
         RETURNING id`,
        [user.id, session.family_id, nextHash, String(REFRESH_TOKEN_TTL_DAYS)],
      );
      await client.query(
        `UPDATE auth_refresh_sessions SET revoked_at = now(), replaced_by_id = $2 WHERE id = $1`,
        [session.id, inserted.rows[0].id],
      );
      await client.query('COMMIT');

      const role = normalizeRole(user.role);
      const accessToken = signAccessToken({ sub: user.id, role, orgId: user.organization_id });
      return {
        accessToken,
        expiresIn: ACCESS_TOKEN_TTL_SECONDS,
        user: toPublicUserDto(user),
        refreshToken: nextRefresh,
      };
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
  }

  async logout(rawRefreshToken: string | undefined): Promise<{ message: string }> {
    if (rawRefreshToken) {
      const tokenHash = hashRefreshToken(rawRefreshToken);
      await this.pool.query(
        `UPDATE auth_refresh_sessions SET revoked_at = now() WHERE token_hash = $1 AND revoked_at IS NULL`,
        [tokenHash],
      );
    }
    return { message: 'Logged out' };
  }

  async getActiveUserById(userId: string): Promise<PublicUserDto & { organizationId: string }> {
    const { rows } = await this.pool.query<UserDbRow>(
      `SELECT id, organization_id, display_name, email, password_hash, role, status,
              COALESCE(organization_name, (SELECT display_name FROM organizations WHERE id = app_users.organization_id)) AS organization_name,
              created_at, profile_image_data_url, job_title, phone_number
       FROM app_users
       WHERE id = $1
       LIMIT 1`,
      [userId],
    );
    const user = rows[0];
    if (!user || user.status !== 'ACTIVE') {
      throw new UnauthorizedException('Session is not active.');
    }
    return {
      ...toPublicUserDto(user),
      organizationId: user.organization_id,
    };
  }
}
