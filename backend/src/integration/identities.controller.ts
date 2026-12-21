import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
  Req,
  StreamableFile,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Pool, type PoolClient } from 'pg';
import { JwtAuthGuard, type AuthenticatedRequest } from '../auth/jwt-auth.guard.js';
import { Roles } from '../auth/roles.decorator.js';
import { RolesGuard } from '../auth/roles.guard.js';
import { PG_POOL } from '../database/database.module.js';
import { MAX_CSV_BYTES } from '../import/csv-parser.js';
import {
  IdentitySearchService,
  type RankedSearchRecord,
} from './identity-search.service.js';
import {
  canSeeArchived,
  DEFAULT_PAGE_SIZE,
  MAX_PAGE_SIZE,
  parseListQuery,
  parseRecordIdentifier,
  readIdentityBody,
  redactIdentityForRole,
  validateIdentityValues,
  type IdentityListQuery,
} from './identity-input.js';

interface IdentityRow {
  id: string;
  external_ref: string | null;
  status: string;
  date_of_birth: string | null;
  gender: string | null;
  created_at: string | Date;
  updated_at: string | Date;
  khmer_name: string | null;
  latin_name: string | null;
}

interface DeletedIdentityRow {
  id: string;
  external_ref: string | null;
  status: string;
}

const IDENTITY_COLUMNS = `
  r.id, r.external_ref, r.status, to_char(r.date_of_birth, 'YYYY-MM-DD') AS date_of_birth,
  r.gender, r.created_at, r.updated_at,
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

@ApiTags('Identities')
@Controller('api/v1/identities')
export class IdentitiesController {
  constructor(
    @Inject(PG_POOL) private readonly pool: Pool,
    private readonly searchService: IdentitySearchService,
  ) {}

  private async fetchRecord(
    executor: Pool | PoolClient,
    organizationId: string,
    identifier: string,
    forUpdate = false,
  ): Promise<IdentityRow | undefined> {
    const { rows } = await executor.query<IdentityRow>(
      `SELECT ${IDENTITY_COLUMNS}
       FROM identity_records r
       WHERE r.organization_id = $1
         AND (r.id::text = lower($2) OR r.external_ref = $2)
       LIMIT 1${forUpdate ? ' FOR UPDATE' : ''}`,
      [organizationId, identifier],
    );
    return rows[0];
  }

  private listFilter(query: IdentityListQuery, organizationId: string): {
    where: string;
    params: unknown[];
  } {
    const params: unknown[] = [organizationId];
    const conditions = ['r.organization_id = $1'];

    if (query.status) {
      params.push(query.status);
      conditions.push(`r.status = $${params.length}`);
    } else {
      conditions.push(`r.status <> 'inactive'`);
    }

    if (query.q) {
      params.push(query.q);
      const placeholder = `$${params.length}`;
      conditions.push(`(
        r.id::text = ${placeholder}
        OR position(${placeholder} in lower(coalesce(r.external_ref, ''))) > 0
        OR EXISTS (
          SELECT 1
          FROM identity_names n
          WHERE n.identity_record_id = r.id
            AND (position(${placeholder} in n.normalized_full_name) > 0
                 OR position(${placeholder} in lower(n.full_name)) > 0)
        )
      )`);
    }

    return { where: conditions.join(' AND '), params };
  }

  private async listRecords(
    request: AuthenticatedRequest,
    rawQuery: Record<string, unknown>,
    defaultLimit: number,
  ) {
    const query = parseListQuery(rawQuery, {
      defaultLimit,
      canSeeArchived: canSeeArchived(request.user.role),
    });
    const { where, params } = this.listFilter(query, request.user.organizationId);

    const countResult = await this.pool.query<{ total: number | string }>(
      `SELECT COUNT(*)::int AS total FROM identity_records r WHERE ${where}`,
      params,
    );
    const total = Number(countResult.rows[0]?.total ?? 0);

    const dataParams = [...params, query.limit, query.offset];
    const { rows } = await this.pool.query<IdentityRow>(
      `SELECT ${IDENTITY_COLUMNS}
       FROM identity_records r
       WHERE ${where}
       ORDER BY r.created_at DESC, r.id ASC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      dataParams,
    );

    return {
      success: true,
      data: rows.map((row) => redactIdentityForRole(row, request.user.role)),
      meta: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.limit)),
      },
    };
  }

  @Get()
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'List identity records with pagination and optional name search' })
  async list(@Query() query: Record<string, unknown>, @Req() request: AuthenticatedRequest) {
    return this.listRecords(request, query, DEFAULT_PAGE_SIZE);
  }

  @Get('workspace')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'List the signed-in organization records for workspace screens' })
  async listWorkspace(
    @Query() query: Record<string, unknown>,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.listRecords(request, query, MAX_PAGE_SIZE);
  }

  @Get('search')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Rank identity records by exact and fuzzy name similarity' })
  async search(@Query() query: Record<string, unknown>, @Req() request: AuthenticatedRequest) {
    return this.searchService.search(request, query);
  }

  @Get(':id')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Get one identity record by UUID or external reference' })
  async detail(@Param('id') id: string, @Req() request: AuthenticatedRequest) {
    const identifier = parseRecordIdentifier(id);
    const record = await this.fetchRecord(
      this.pool,
      request.user.organizationId,
      identifier,
    );
    if (!record || (!canSeeArchived(request.user.role) && record.status === 'inactive')) {
      throw new NotFoundException('Identity record not found.');
    }
    return { success: true, data: redactIdentityForRole(record, request.user.role) };
  }

  @Post()
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('SUPERADMIN', 'ADMIN')
  @ApiOperation({ summary: 'Create an identity record in the current organization' })
  async create(@Body() body: unknown, @Req() request: AuthenticatedRequest) {
    const fields = readIdentityBody(body, { partial: false });
    const externalRef = `KID-${randomUUID()}`;
    const validated = validateIdentityValues(fields, externalRef);
    if (!validated.khmerName) {
      throw new BadRequestException('Khmer full name is required.');
    }

    const { khmerName, khmerNormalized, latinName, latinNormalized, dateOfBirth, gender } =
      validated;
    const { rows } = await this.pool.query<IdentityRow>(
      `WITH record AS (
        INSERT INTO identity_records (organization_id, external_ref, date_of_birth, gender, created_by, updated_by)
        VALUES ($1, $2, $3, $4, $5, $5)
        RETURNING id, external_ref, status, date_of_birth, gender, created_at, updated_at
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
      SELECT record.id, record.external_ref, record.status, record.gender,
        record.created_at, record.updated_at,
        to_char(record.date_of_birth, 'YYYY-MM-DD') AS date_of_birth,
        $6::text AS khmer_name, $8::text AS latin_name
      FROM record`,
      [
        request.user.organizationId,
        externalRef,
        dateOfBirth,
        gender,
        request.user.id,
        khmerName,
        khmerNormalized,
        latinName,
        latinNormalized,
      ],
    );
    return { success: true, data: rows[0] };
  }

  @Patch(':id')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('SUPERADMIN', 'ADMIN')
  @ApiOperation({ summary: 'Update an identity record by UUID or external reference' })
  async update(
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() request: AuthenticatedRequest,
  ) {
    const identifier = parseRecordIdentifier(id);
    const fields = readIdentityBody(body, { partial: true });
    const client = await this.pool.connect();

    try {
      await client.query('BEGIN');
      const existing = await this.fetchRecord(
        client,
        request.user.organizationId,
        identifier,
        true,
      );
      if (!existing) {
        throw new NotFoundException('Identity record not found.');
      }

      const merged = {
        khmer_name: fields.khmer_name ?? existing.khmer_name ?? '',
        latin_name:
          fields.latin_name !== undefined ? fields.latin_name : existing.latin_name ?? '',
        date_of_birth:
          fields.date_of_birth !== undefined
            ? fields.date_of_birth
            : existing.date_of_birth ?? '',
        gender: fields.gender !== undefined ? fields.gender : existing.gender ?? '',
      };
      const validated = validateIdentityValues(
        merged,
        existing.external_ref ?? `KID-${existing.id}`,
      );
      if (!validated.khmerName) {
        throw new BadRequestException('Khmer full name is required.');
      }

      await client.query(
        `UPDATE identity_records
         SET date_of_birth = $3, gender = $4, updated_by = $5
         WHERE id = $1 AND organization_id = $2`,
        [
          existing.id,
          request.user.organizationId,
          validated.dateOfBirth,
          validated.gender,
          request.user.id,
        ],
      );

      // Imported records without a Khmer name may hold a Latin primary name.
      // Demote it to a transliteration before making Khmer the primary form.
      await client.query(
        `UPDATE identity_names
         SET is_primary = false, name_type = 'transliteration'
         WHERE identity_record_id = $1 AND is_primary AND script <> 'khmer'`,
        [existing.id],
      );

      const khmerUpdated = await client.query(
        `UPDATE identity_names
         SET full_name = $2, normalized_full_name = $3, name_type = 'primary', is_primary = true
         WHERE identity_record_id = $1 AND script = 'khmer' AND name_type = 'primary'`,
        [existing.id, validated.khmerName, validated.khmerNormalized ?? validated.khmerName.toLowerCase()],
      );
      if ((khmerUpdated.rowCount ?? 0) === 0) {
        await client.query(
          `INSERT INTO identity_names
             (identity_record_id, script, name_type, full_name, normalized_full_name, is_primary)
           VALUES ($1, 'khmer', 'primary', $2, $3, true)`,
          [existing.id, validated.khmerName, validated.khmerNormalized ?? validated.khmerName.toLowerCase()],
        );
      }

      if (validated.latinName) {
        const latinUpdated = await client.query(
          `WITH target AS (
             SELECT id
             FROM identity_names
             WHERE identity_record_id = $1 AND script = 'latin' AND name_type = 'transliteration'
             ORDER BY is_primary DESC, created_at ASC, id ASC
             LIMIT 1
           )
           UPDATE identity_names n
           SET full_name = $2, normalized_full_name = $3
           FROM target
           WHERE n.id = target.id`,
          [existing.id, validated.latinName, validated.latinNormalized ?? validated.latinName.toLowerCase()],
        );
        if ((latinUpdated.rowCount ?? 0) === 0) {
          await client.query(
            `INSERT INTO identity_names
               (identity_record_id, script, name_type, full_name, normalized_full_name, is_primary)
             VALUES ($1, 'latin', 'transliteration', $2, $3, false)`,
            [existing.id, validated.latinName, validated.latinNormalized ?? validated.latinName.toLowerCase()],
          );
        }
      } else {
        await client.query(
          `DELETE FROM identity_names
           WHERE identity_record_id = $1 AND script = 'latin' AND name_type = 'transliteration'`,
          [existing.id],
        );
      }

      const updated = await this.fetchRecord(client, request.user.organizationId, existing.id);
      if (!updated) {
        throw new NotFoundException('Identity record not found.');
      }
      await client.query('COMMIT');
      return { success: true, data: redactIdentityForRole(updated, request.user.role) };
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  }

  @Delete(':id')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('SUPERADMIN', 'ADMIN')
  @ApiOperation({ summary: 'Soft-delete (archive) an identity record (Admin only)' })
  @ApiOkResponse({ description: 'Identity record archived and restorable by an Admin.' })
  async remove(@Param('id') id: string, @Req() request: AuthenticatedRequest) {
    const identifier = parseRecordIdentifier(id);
    const { rows } = await this.pool.query<DeletedIdentityRow>(
      `UPDATE identity_records
       SET status = 'inactive', updated_by = $3
       WHERE organization_id = $1
         AND (id::text = lower($2) OR external_ref = $2)
       RETURNING id, external_ref, status`,
      [request.user.organizationId, identifier, request.user.id],
    );
    if (!rows[0]) {
      throw new NotFoundException('Identity record not found.');
    }
    return {
      success: true,
      data: {
        id: rows[0].id,
        externalRef: rows[0].external_ref,
        status: rows[0].status,
        archived: true,
      },
    };
  }

  @Post(':id/archive')
  @HttpCode(200)
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('SUPERADMIN', 'ADMIN')
  @ApiOperation({ summary: 'Archive an identity record (Admin only)' })
  async archive(@Param('id') id: string, @Req() request: AuthenticatedRequest) {
    return this.remove(id, request);
  }

  @Post(':id/restore')
  @HttpCode(200)
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('SUPERADMIN', 'ADMIN')
  @ApiOperation({ summary: 'Restore an archived identity record (Admin only)' })
  async restore(@Param('id') id: string, @Req() request: AuthenticatedRequest) {
    const identifier = parseRecordIdentifier(id);
    const { rows } = await this.pool.query<DeletedIdentityRow>(
      `UPDATE identity_records
       SET status = 'active', updated_by = $3
       WHERE organization_id = $1
         AND (id::text = lower($2) OR external_ref = $2)
         AND status = 'inactive'
       RETURNING id, external_ref, status`,
      [request.user.organizationId, identifier, request.user.id],
    );
    if (!rows[0]) {
      const existing = await this.fetchRecord(
        this.pool,
        request.user.organizationId,
        identifier,
      );
      if (!existing) {
        throw new NotFoundException('Identity record not found.');
      }
      throw new ConflictException('Only archived records can be restored.');
    }
    return {
      success: true,
      data: {
        id: rows[0].id,
        externalRef: rows[0].external_ref,
        status: rows[0].status,
        restored: true,
      },
    };
  }

  @Post('export')
  @HttpCode(200)
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('SUPERADMIN', 'ADMIN')
  @UseInterceptors(FileInterceptor('ids', { limits: { fileSize: MAX_CSV_BYTES } }))
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Export selected identity records as CSV' })
  async export(
    @UploadedFile() file: { buffer: Buffer } | undefined,
    @Req() request: AuthenticatedRequest,
  ) {
    const ids = selectedRecordIds(file);
    const { rows } = await this.pool.query<IdentityRow>(
      `SELECT ${IDENTITY_COLUMNS}
       FROM unnest($2::uuid[]) WITH ORDINALITY AS requested(id, position)
       JOIN identity_records r ON r.id = requested.id
       WHERE r.organization_id = $1
       ORDER BY requested.position`,
      [request.user.organizationId, ids],
    );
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
  @ApiOperation({ summary: 'Soft-delete selected identity records (Admin only)' })
  async removeSelected(
    @UploadedFile() file: { buffer: Buffer } | undefined,
    @Req() request: AuthenticatedRequest,
  ) {
    const ids = selectedRecordIds(file);
    const { rows } = await this.pool.query<{ id: string }>(
      `UPDATE identity_records
       SET status = 'inactive', updated_by = $3
       WHERE organization_id = $1 AND id = ANY($2::uuid[])
       RETURNING id`,
      [request.user.organizationId, ids, request.user.id],
    );
    return { success: true, data: { deletedIds: rows.map((row) => row.id) } };
  }
}
