import { Controller, Get, Inject, Res } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { Pool } from 'pg';
import { PG_POOL } from '../database/database.module.js';
import { NlpService } from '../nlp/nlp.service.js';

type DependencyState = 'ok' | 'error';

export interface SystemHealth {
  status: 'ok' | 'degraded' | 'unhealthy';
  dependencies: {
    postgres: DependencyState;
    nlp: DependencyState;
  };
}

/**
 * Public liveness and detailed dependency health.
 *
 * `/api/health` stays minimal so it is safe to expose. The detailed route is
 * used by Compose health checks and acceptance tests to prove NestJS can reach
 * both PostgreSQL and FastAPI.
 */
@ApiTags('Health')
@Controller()
export class HealthController {
  constructor(
    @Inject(PG_POOL) private readonly pool: Pool,
    private readonly nlp: NlpService,
  ) {}

  @Get('api/health')
  @ApiOperation({ summary: 'Minimal public liveness check' })
  @ApiOkResponse({ description: 'Service is live.' })
  health(): { status: 'ok' } {
    return { status: 'ok' };
  }

  @Get('api/v1/system/health')
  @ApiOperation({ summary: 'Check NestJS, PostgreSQL and FastAPI dependencies' })
  async systemHealth(@Res({ passthrough: true }) response: Response): Promise<SystemHealth> {
    const dependencies: SystemHealth['dependencies'] = { postgres: 'error', nlp: 'error' };

    try {
      await this.pool.query('SELECT 1');
      dependencies.postgres = 'ok';
    } catch {
      dependencies.postgres = 'error';
    }

    try {
      await this.nlp.health();
      dependencies.nlp = 'ok';
    } catch {
      dependencies.nlp = 'error';
    }

    if (dependencies.postgres !== 'ok') {
      response.status(503);
      return { status: 'unhealthy', dependencies };
    }

    if (dependencies.nlp !== 'ok') {
      response.status(200);
      return { status: 'degraded', dependencies };
    }

    response.status(200);
    return { status: 'ok', dependencies };
  }
}
