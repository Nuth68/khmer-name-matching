import { BadRequestException, Controller, Get, Inject, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Pool } from 'pg';
import { JwtAuthGuard, type AuthenticatedRequest } from '../auth/jwt-auth.guard.js';
import { Roles } from '../auth/roles.decorator.js';
import { RolesGuard } from '../auth/roles.guard.js';
import { PG_POOL } from '../database/database.module.js';

const DAY_MS = 86_400_000;

interface DashboardMetrics {
  totalRecords: number;
  potentialDuplicates: number;
  coreFieldCompleteness: number | null;
  activity: { bucket: string; comparisons: number }[];
  scripts: { scriptPair: string; count: number }[];
}

function parseReportDate(value: unknown): number {
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !value.startsWith('0000')) {
    const time = Date.parse(`${value}T00:00:00Z`);
    if (Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value) return time;
  }
  throw new BadRequestException('Report dates must be valid YYYY-MM-DD dates.');
}

@ApiTags('Dashboard')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('SUPERADMIN', 'ADMIN')
@Controller('api/v1/dashboard')
export class DashboardController {
  constructor(@Inject(PG_POOL) private readonly pool: Pool) {}

  @Get()
  @ApiOperation({ summary: 'Get current identity totals and saved comparisons for a UTC date range' })
  @ApiQuery({ name: 'from', description: 'Inclusive first day (YYYY-MM-DD)' })
  @ApiQuery({ name: 'to', description: 'Inclusive last day (YYYY-MM-DD)' })
  async getDashboard(@Query('from') from: string, @Query('to') to: string, @Req() request: AuthenticatedRequest) {
    const days = (parseReportDate(to) - parseReportDate(from)) / DAY_MS + 1;
    if (days < 1) throw new BadRequestException('The start date must be on or before the end date.');
    const bucketSize = days <= 62 ? 'day' : days <= 730 ? 'month' : 'year';

    const { rows } = await this.pool.query<DashboardMetrics>(`
      WITH identity_totals AS (
        SELECT
          COUNT(*)::int AS total_records,
          ROUND(100.0 * COUNT(*) FILTER (
            WHERE record.external_ref IS NOT NULL AND EXISTS (
              SELECT 1 FROM identity_names name
              WHERE name.identity_record_id = record.id AND name.is_primary
            )
          ) / NULLIF(COUNT(*), 0), 1)::double precision AS core_field_completeness
        FROM identity_records record
        WHERE record.organization_id = $1 AND record.status IN ('active', 'review')
      ), saved_comparisons AS (
        SELECT result.created_at AT TIME ZONE 'UTC' AS compared_at, result.script_pair
        FROM name_comparison_results result
        JOIN identity_names left_name ON left_name.id = result.left_identity_name_id
        JOIN identity_records left_record ON left_record.id = left_name.identity_record_id
        JOIN identity_names right_name ON right_name.id = result.right_identity_name_id
        JOIN identity_records right_record ON right_record.id = right_name.identity_record_id
        WHERE left_record.organization_id = $1 AND right_record.organization_id = $1
          AND result.created_at >= ($2::date::timestamp AT TIME ZONE 'UTC')
          AND result.created_at < (($3::date + 1)::timestamp AT TIME ZONE 'UTC')
      ), activity_counts AS (
        SELECT date_trunc($4, compared_at) AS bucket, COUNT(*)::int AS comparisons
        FROM saved_comparisons
        GROUP BY 1
      ), time_buckets AS (
        SELECT generate_series(
          date_trunc($4, $2::date::timestamp),
          date_trunc($4, $3::date::timestamp),
          ('1 ' || $4)::interval
        ) AS bucket
      ), script_counts AS (
        SELECT script_pair, COUNT(*)::int AS count
        FROM saved_comparisons
        GROUP BY script_pair
      )
      SELECT
        identity_totals.total_records AS "totalRecords",
        identity_totals.core_field_completeness AS "coreFieldCompleteness",
        (SELECT COUNT(*)::int FROM identity_match_candidates WHERE organization_id = $1) AS "potentialDuplicates",
        COALESCE((
          SELECT jsonb_agg(jsonb_build_object(
            'bucket', to_char(time_buckets.bucket, 'YYYY-MM-DD'),
            'comparisons', COALESCE(activity_counts.comparisons, 0)
          ) ORDER BY time_buckets.bucket)
          FROM time_buckets LEFT JOIN activity_counts USING (bucket)
        ), '[]'::jsonb) AS activity,
        COALESCE((
          SELECT jsonb_agg(jsonb_build_object('scriptPair', script_pair, 'count', count) ORDER BY script_pair)
          FROM script_counts
        ), '[]'::jsonb) AS scripts
      FROM identity_totals
    `, [request.user.organizationId, from, to, bucketSize]);

    return { success: true, data: { ...rows[0], bucketSize, verifiedIdentities: null } };
  }
}
