import { Controller, Get, Inject, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Pool } from 'pg';
import { JwtAuthGuard, type AuthenticatedRequest } from '../auth/jwt-auth.guard.js';
import { Roles } from '../auth/roles.decorator.js';
import { RolesGuard } from '../auth/roles.guard.js';
import { PG_POOL } from '../database/database.module.js';

interface DuplicateMetrics {
  potentialDuplicates: number;
  highConfidence: number;
  underReview: number;
  resolvedThisMonth: number;
}

@ApiTags('Duplicates')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('SUPERADMIN', 'ADMIN', 'REVIEWER')
@Controller('api/v1/duplicates')
export class DuplicateMetricsController {
  constructor(@Inject(PG_POOL) private readonly pool: Pool) {}

  @Get('metrics')
  @ApiOperation({ summary: 'Get duplicate metrics for the current organization' })
  @ApiOkResponse({ description: 'Saved candidate counts and resolutions for the current UTC month.' })
  async getMetrics(@Req() request: AuthenticatedRequest) {
    const { rows } = await this.pool.query<DuplicateMetrics>(`
      WITH month_bounds AS (
        SELECT date_trunc('month', CURRENT_TIMESTAMP AT TIME ZONE 'UTC') AS month_start
      )
      SELECT
        COUNT(*)::int AS "potentialDuplicates",
        (COUNT(*) FILTER (WHERE candidate.overall_score >= 90))::int AS "highConfidence",
        (COUNT(*) FILTER (WHERE candidate.match_status = 'review'))::int AS "underReview",
        (COUNT(*) FILTER (
          WHERE latest.decision IN ('accepted', 'rejected')
            AND latest.decided_at AT TIME ZONE 'UTC' >= month_bounds.month_start
            AND latest.decided_at AT TIME ZONE 'UTC' < month_bounds.month_start + INTERVAL '1 month'
        ))::int AS "resolvedThisMonth"
      FROM identity_match_candidates candidate
      CROSS JOIN month_bounds
      LEFT JOIN LATERAL (
        SELECT decision, decided_at
        FROM identity_review_decisions
        WHERE organization_id = candidate.organization_id
          AND candidate_id = candidate.id
        ORDER BY decided_at DESC, id DESC
        LIMIT 1
      ) latest ON true
      WHERE candidate.organization_id = $1
    `, [request.user.organizationId]);

    return { success: true, data: rows[0] };
  }
}
