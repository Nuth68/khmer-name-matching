import { Test, TestingModule } from '@nestjs/testing';
import type { Response } from 'express';
import { Pool } from 'pg';
import { PG_POOL } from '../database/database.module.js';
import { NlpService } from '../nlp/nlp.service.js';
import { HealthController } from './health.controller.js';

function fakeResponse() {
  const status = vi.fn();
  return { status } as unknown as Response & { status: ReturnType<typeof vi.fn> };
}

describe('HealthController', () => {
  let controller: HealthController;
  const query = vi.fn();
  const nlpHealth = vi.fn();

  beforeEach(async () => {
    query.mockReset();
    nlpHealth.mockReset();
    const module: TestingModule = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [
        { provide: PG_POOL, useValue: { query } as unknown as Pool },
        { provide: NlpService, useValue: { health: nlpHealth } },
      ],
    }).compile();

    controller = module.get(HealthController);
  });

  it('reports a minimal liveness response', () => {
    expect(controller.health()).toEqual({ status: 'ok' });
  });

  it('reports healthy dependencies', async () => {
    query.mockResolvedValue({ rows: [] });
    nlpHealth.mockResolvedValue(undefined);
    const response = fakeResponse();

    await expect(controller.systemHealth(response)).resolves.toEqual({
      status: 'ok',
      dependencies: { postgres: 'ok', nlp: 'ok' },
    });
    expect(response.status).toHaveBeenCalledWith(200);
  });

  it('reports degraded when NLP is down but PostgreSQL is up', async () => {
    query.mockResolvedValue({ rows: [] });
    nlpHealth.mockRejectedValue(new Error('down'));
    const response = fakeResponse();

    await expect(controller.systemHealth(response)).resolves.toEqual({
      status: 'degraded',
      dependencies: { postgres: 'ok', nlp: 'error' },
    });
    expect(response.status).toHaveBeenCalledWith(200);
  });

  it('returns 503 when PostgreSQL is down', async () => {
    query.mockRejectedValue(new Error('down'));
    nlpHealth.mockResolvedValue(undefined);
    const response = fakeResponse();

    await expect(controller.systemHealth(response)).resolves.toEqual({
      status: 'unhealthy',
      dependencies: { postgres: 'error', nlp: 'ok' },
    });
    expect(response.status).toHaveBeenCalledWith(503);
  });
});
