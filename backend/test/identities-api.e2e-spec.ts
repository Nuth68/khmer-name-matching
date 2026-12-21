import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { JwtAuthGuard } from '../src/auth/jwt-auth.guard.js';
import { PG_POOL } from '../src/database/database.module.js';
import { ApiExceptionFilter } from '../src/http/api-exception.filter.js';
import { IdentitiesController } from '../src/integration/identities.controller.js';
import { IdentitySearchService } from '../src/integration/identity-search.service.js';

const ORG = '11111111-1111-4111-8111-111111111111';
const RECORD_ID = '33333333-3333-4333-8333-333333333331';

const record = {
  id: RECORD_ID,
  external_ref: 'STU-0001',
  status: 'active',
  date_of_birth: '2003-05-15',
  gender: 'female',
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-02T00:00:00Z',
  khmer_name: 'សុខ ដារ៉ា',
  latin_name: 'Sok Dara',
};

describe('Identity records API (e2e contract)', () => {
  let app: INestApplication<App>;
  const query = vi.fn();
  const connect = vi.fn();
  const search = vi.fn();

  beforeEach(async () => {
    query.mockReset();
    connect.mockReset();
    search.mockReset();
    query.mockResolvedValue({ rows: [] });

    const module: TestingModule = await Test.createTestingModule({
      controllers: [IdentitiesController],
      providers: [
        { provide: PG_POOL, useValue: { query, connect } },
        { provide: IdentitySearchService, useValue: { search } },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate: (context: {
          switchToHttp: () => { getRequest: () => { headers: Record<string, string>; user?: unknown } };
        }) => {
          const req = context.switchToHttp().getRequest();
          req.user = {
            id: 'user-1',
            organizationId: ORG,
            role: req.headers['x-test-role'] ?? 'ADMIN',
          };
          return true;
        },
      })
      .compile();

    app = module.createNestApplication();
    app.useGlobalFilters(new ApiExceptionFilter());
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('matches the static workspace route before the :id route', async () => {
    query
      .mockResolvedValueOnce({ rows: [{ total: 1 }] })
      .mockResolvedValueOnce({ rows: [record] });

    const response = await request(app.getHttpServer())
      .get('/api/v1/identities/workspace')
      .set('x-test-role', 'ADMIN')
      .expect(200);

    expect(response.body).toMatchObject({
      success: true,
      meta: { page: 1, limit: 100, total: 1, totalPages: 1 },
    });
    expect(query).toHaveBeenCalledTimes(2);
  });

  it('matches the static search route and forwards query options', async () => {
    search.mockResolvedValue({
      success: true,
      data: [],
      meta: {
        page: 1,
        limit: 20,
        total: 0,
        totalPages: 1,
        mode: 'exact',
        matchingStatus: 'not_requested',
        candidateLimit: 100,
        candidatesEvaluated: 0,
        truncated: false,
      },
    });

    const response = await request(app.getHttpServer())
      .get('/api/v1/identities/search?q=sok&mode=exact&page=2&limit=5')
      .expect(200);

    expect(response.body.meta.mode).toBe('exact');
    expect(search).toHaveBeenCalledWith(
      expect.objectContaining({ user: expect.objectContaining({ organizationId: ORG }) }),
      { q: 'sok', mode: 'exact', page: '2', limit: '5' },
    );
    expect(query).not.toHaveBeenCalled();
  });

  it('returns the viewer-safe list projection over HTTP', async () => {
    query
      .mockResolvedValueOnce({ rows: [{ total: 1 }] })
      .mockResolvedValueOnce({ rows: [record] });

    const response = await request(app.getHttpServer())
      .get('/api/v1/identities?q=sok&limit=10')
      .set('x-test-role', 'VIEWER')
      .expect(200);

    expect(response.body.data[0]).toMatchObject({ date_of_birth: '2003', gender: null });
    expect(query.mock.calls[1][1]).toEqual([ORG, 'sok', 10, 0]);
  });

  it('denies record creation to non-admin roles', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/identities')
      .set('x-test-role', 'VIEWER')
      .send({ khmer_name: 'សុខ ដារ៉ា' })
      .expect(403);

    expect(response.body).toEqual({
      success: false,
      error: {
        code: 'FORBIDDEN',
        message: 'Insufficient permissions for this operation.',
        details: [],
      },
    });
    expect(query).not.toHaveBeenCalled();
  });

  it('creates a record for an admin', async () => {
    query.mockResolvedValueOnce({ rows: [record] });

    const response = await request(app.getHttpServer())
      .post('/api/v1/identities')
      .set('x-test-role', 'ADMIN')
      .send({ khmer_name: 'សុខ ដារ៉ា', latin_name: 'Sok Dara' })
      .expect(201);

    expect(response.body).toEqual({ success: true, data: record });
  });

  it('returns 400 for an invalid identifier and 404 for a missing record', async () => {
    const invalid = await request(app.getHttpServer())
      .get('/api/v1/identities/bad%20id!')
      .expect(400);
    expect(invalid.body.error.code).toBe('VALIDATION_ERROR');

    const missing = await request(app.getHttpServer())
      .get(`/api/v1/identities/${RECORD_ID}`)
      .expect(404);
    expect(missing.body.error).toMatchObject({
      code: 'NOT_FOUND',
      message: 'Identity record not found.',
    });
  });

  it('denies updates to reviewers and archives records for admins', async () => {
    await request(app.getHttpServer())
      .patch(`/api/v1/identities/${RECORD_ID}`)
      .set('x-test-role', 'REVIEWER')
      .send({ latin_name: 'Sok Dara' })
      .expect(403);

    query.mockResolvedValueOnce({
      rows: [{ id: RECORD_ID, external_ref: 'STU-0001', status: 'inactive' }],
    });
    const archived = await request(app.getHttpServer())
      .delete(`/api/v1/identities/${RECORD_ID}`)
      .set('x-test-role', 'ADMIN')
      .expect(200);

    expect(archived.body).toEqual({
      success: true,
      data: {
        id: RECORD_ID,
        externalRef: 'STU-0001',
        status: 'inactive',
        archived: true,
      },
    });
  });
});
