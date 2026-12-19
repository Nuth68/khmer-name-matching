import {
  Controller,
  Delete,
  Get,
  Inject,
  NotFoundException,
  Param,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Pool } from 'pg';
import { JwtAuthGuard, type AuthenticatedRequest } from '../auth/jwt-auth.guard.js';
import { Roles } from '../auth/roles.decorator.js';
import { RolesGuard } from '../auth/roles.guard.js';
import { PG_POOL } from '../database/database.module.js';

interface IdentityRow {
  id: string;
  external_ref: string;
  status: string;
  date_of_birth: string | null;
  gender: string | null;
  created_at: string | Date;
  khmer_name: string | null;
  latin_name: string | null;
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
      SELECT
        r.id,
        r.external_ref,
        r.status,
        r.date_of_birth,
        r.gender,
        r.created_at,
        (
          SELECT n.full_name
          FROM identity_names n
          WHERE n.identity_record_id = r.id
            AND n.script = 'khmer'
            AND n.name_type = 'primary'
          LIMIT 1
        ) AS khmer_name,
        (
          SELECT n.full_name
          FROM identity_names n
          WHERE n.identity_record_id = r.id
            AND n.script = 'latin'
          ORDER BY n.is_primary DESC, n.created_at ASC
          LIMIT 1
        ) AS latin_name
      FROM identity_records r
      ORDER BY r.external_ref
    `);

    return {
      success: true,
      data: rows,
      meta: { total: rows.length },
    };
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
