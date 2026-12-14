import { Controller, Get, Inject } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Pool } from 'pg';
import { PG_POOL } from '../database/database.module.js';

interface IdentityRow {
  id: string;
  external_ref: string;
  status: string;
  date_of_birth: string | null;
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
}
