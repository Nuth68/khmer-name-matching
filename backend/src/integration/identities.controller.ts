import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  NotFoundException,
  Param,
  Post,
  Req,
  StreamableFile,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Pool } from 'pg';
import { JwtAuthGuard, type AuthenticatedRequest } from '../auth/jwt-auth.guard.js';
import { Roles } from '../auth/roles.decorator.js';
import { RolesGuard } from '../auth/roles.guard.js';
import { PG_POOL } from '../database/database.module.js';
import { MAX_CSV_BYTES } from '../import/csv-parser.js';
import { validateCsvIdentityRow } from '../import/import.dto.js';

interface IdentityRow {
  id: string;
  external_ref: string | null;
  status: string;
  date_of_birth: string | null;
  gender: string | null;
  created_at: string | Date;
  khmer_name: string | null;
  latin_name: string | null;
}

const IDENTITY_COLUMNS = `
  r.id, r.external_ref, r.status, to_char(r.date_of_birth, 'YYYY-MM-DD') AS date_of_birth,
  r.gender, r.created_at,
  (
    SELECT n.full_name
    FROM identity_names n
    WHERE n.identity_record_id = r.id AND n.script = 'khmer' AND n.name_type = 'primary'
    LIMIT 1
  ) AS khmer_name,
  (
    SELECT n.full_name
    FROM identity_names n
    WHERE n.identity_record_id = r.id AND n.script = 'latin'
    ORDER BY n.is_primary DESC, n.created_at ASC
    LIMIT 1
  ) AS latin_name
`;

const UUID_PATTERN = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;

function selectedRecordIds(file: { buffer: Buffer } | undefined): string[] {
  let ids: unknown;
  try {
    ids = file && JSON.parse(file.buffer.toString('utf8'));
  } catch {
    throw new BadRequestException('The supplied identity record IDs must be valid JSON.');
  }
  if (!Array.isArray(ids) || ids.length === 0 || !ids.every((id) => typeof id === 'string' && UUID_PATTERN.test(id))) {
    throw new BadRequestException('Provide a non-empty list of identity record IDs.');
  }
  return [...new Set(ids.map((id: string) => id.toLowerCase()))];
}

function csvValue(value: string): string {
  const escaped = /^[\s\u0000-\u001f]*[=+@-]|^[\t\r\n]/u.test(value) ? `'${value}` : value;
  return `"${escaped.replaceAll('"', '""')}"`;
}

/**
 * Read-only identity list used to prove the React → NestJS → PostgreSQL path.
 *
 * Authentication, filtering and pagination are later tasks; this endpoint only
 * exposes the fictional seeded records required for W4-02 integration.
 */
@ApiTags('Identities')
@Controller('api/v1/identities')
export class IdentitiesController {
  constructor(@Inject(PG_POOL) private readonly pool: Pool) {}

  @Get()
  @ApiOperation({ summary: 'List seeded identity records from PostgreSQL' })
  @ApiOkResponse({ description: 'Identity records with their primary names.' })
  async list() {
    const { rows } = await this.pool.query<IdentityRow>(`
      SELECT ${IDENTITY_COLUMNS}
      FROM identity_records r
      ORDER BY r.external_ref
    `);

    return {
      success: true,
      data: rows,
      meta: { total: rows.length },
    };
  }

  @Get('workspace')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'List identity records for the signed-in organization' })
  async listWorkspace(@Req() request: AuthenticatedRequest) {
    const { rows } = await this.pool.query<IdentityRow>(`
      SELECT ${IDENTITY_COLUMNS}
      FROM identity_records r
      WHERE r.organization_id = $1
      ORDER BY r.external_ref, r.id
    `, [request.user.organizationId]);
    const records = request.user.role === 'VIEWER'
      ? rows.map((row) => ({ ...row, date_of_birth: row.date_of_birth?.slice(0, 4) ?? null, gender: null }))
      : rows;
    return { success: true, data: records, meta: { total: records.length } };
  }

  @Post()
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('SUPERADMIN', 'ADMIN')
  @ApiOperation({ summary: 'Create an identity record in the current organization' })
  async create(@Body() body: unknown, @Req() request: AuthenticatedRequest) {
    if (!body || typeof body !== 'object' || Array.isArray(body)
      || Object.entries(body).some(([key, value]) =>
        !['khmer_name', 'latin_name', 'date_of_birth', 'gender'].includes(key) || typeof value !== 'string',
      )) {
      throw new BadRequestException('Provide identity fields as strings.');
    }
    const fields = body as Record<string, string>;
    if (!fields.khmer_name?.trim()) throw new BadRequestException('Khmer full name is required.');
    const validated = validateCsvIdentityRow({ ...fields, external_ref: `KID-${randomUUID()}` });
    if (!validated.ok) throw new BadRequestException(validated.reason);
    const { externalRef, dateOfBirth, gender, khmerName, khmerNormalized, latinName, latinNormalized } = validated.data;
    const { rows } = await this.pool.query<IdentityRow>(`
      WITH record AS (
        INSERT INTO identity_records (organization_id, external_ref, date_of_birth, gender, created_by, updated_by)
        VALUES ($1, $2, $3, $4, $5, $5)
        RETURNING id, external_ref, status, date_of_birth, gender, created_at
      ), names AS (
        INSERT INTO identity_names (identity_record_id, script, name_type, full_name, normalized_full_name, is_primary)
        SELECT record.id, value.script, value.name_type, value.full_name, value.normalized, value.is_primary
        FROM record
        CROSS JOIN (VALUES
          ('khmer', 'primary', $6::text, $7::text, true),
          ('latin', 'transliteration', $8::text, $9::text, false)
        ) AS value(script, name_type, full_name, normalized, is_primary)
        WHERE value.full_name IS NOT NULL
      )
      SELECT record.id, record.external_ref, record.status, record.gender, record.created_at,
        to_char(record.date_of_birth, 'YYYY-MM-DD') AS date_of_birth,
        $6::text AS khmer_name, $8::text AS latin_name
      FROM record
    `, [request.user.organizationId, externalRef, dateOfBirth, gender, request.user.id,
      khmerName, khmerNormalized, latinName, latinNormalized]);
    return { success: true, data: rows[0] };
  }

  @Post('export')
  @HttpCode(200)
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('SUPERADMIN', 'ADMIN')
  @UseInterceptors(FileInterceptor('ids', { limits: { fileSize: MAX_CSV_BYTES } }))
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Export selected identity records as CSV' })
  async export(@UploadedFile() file: { buffer: Buffer } | undefined, @Req() request: AuthenticatedRequest) {
    const ids = selectedRecordIds(file);
    const { rows } = await this.pool.query<IdentityRow>(`
      SELECT ${IDENTITY_COLUMNS}
      FROM unnest($2::uuid[]) WITH ORDINALITY AS requested(id, position)
      JOIN identity_records r ON r.id = requested.id
      WHERE r.organization_id = $1
      ORDER BY requested.position
    `, [request.user.organizationId, ids]);
    if (rows.length !== ids.length) {
      throw new NotFoundException('Some selected records are no longer available. Refresh the list and try again.');
    }

    const lines = ['ID,Khmer Name,Latin Name,DOB,Gender,Phone,Province,Status'];
    for (const row of rows) {
      const gender = row.gender ?? '';
      const status = row.status === 'review' ? 'Review' : row.khmer_name && row.latin_name ? 'Verified' : 'Incomplete';
      lines.push([
        row.external_ref ?? row.id,
        row.khmer_name ?? '',
        row.latin_name ?? '',
        row.date_of_birth ?? '',
        gender.charAt(0).toUpperCase() + gender.slice(1),
        '',
        '',
        status,
      ].map(csvValue).join(','));
    }
    return new StreamableFile(Buffer.from(`\uFEFF${lines.join('\r\n')}\r\n`, 'utf8'), {
      type: 'text/csv; charset=utf-8',
      disposition: 'attachment; filename="identity-records.csv"',
    });
  }

  @Post('bulk-delete')
  @HttpCode(200)
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('SUPERADMIN', 'ADMIN')
  @UseInterceptors(FileInterceptor('ids', { limits: { fileSize: MAX_CSV_BYTES } }))
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Delete selected identity records in the current organization' })
  async removeSelected(@UploadedFile() file: { buffer: Buffer } | undefined, @Req() request: AuthenticatedRequest) {
    const ids = selectedRecordIds(file);
    const { rows } = await this.pool.query<{ id: string }>(`
      DELETE FROM identity_records
      WHERE organization_id = $1 AND id = ANY($2::uuid[])
      RETURNING id
    `, [request.user.organizationId, ids]);
    return { success: true, data: { deletedIds: rows.map((row) => row.id) } };
  }

  @Delete(':externalRef')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('SUPERADMIN', 'ADMIN')
  @ApiOperation({ summary: 'Delete an identity record by external_ref or id (Admin only)' })
  @ApiOkResponse({ description: 'Identity record deleted.' })
  async remove(@Param('externalRef') externalRef: string, @Req() req: AuthenticatedRequest) {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const found = await client.query<{ id: string; external_ref: string }>(
        `SELECT id, external_ref
         FROM identity_records
         WHERE organization_id = $1 AND (external_ref = $2 OR id::text = $2)
         LIMIT 1`,
        [req.user.organizationId, externalRef],
      );
      if (found.rows.length === 0) {
        await client.query('ROLLBACK');
        throw new NotFoundException(`Identity record "${externalRef}" not found.`);
      }
      const record = found.rows[0];
      await client.query(`DELETE FROM identity_names WHERE identity_record_id = $1`, [record.id]);
      await client.query(`DELETE FROM identity_records WHERE id = $1`, [record.id]);
      await client.query('COMMIT');
      return {
        success: true,
        data: { deleted: true, id: record.id, externalRef: record.external_ref },
      };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }
}
