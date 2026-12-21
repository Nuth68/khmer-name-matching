import { Test, TestingModule } from '@nestjs/testing';
import { Pool } from 'pg';
import { JwtAuthGuard, type AuthenticatedRequest } from '../auth/jwt-auth.guard.js';
import { PG_POOL } from '../database/database.module.js';
import { IdentitiesController } from './identities.controller.js';

describe('IdentitiesController', () => {
  let controller: IdentitiesController;
  const query = vi.fn();
  const request = { user: { organizationId: 'org-1', role: 'ADMIN' } } as AuthenticatedRequest;

  beforeEach(async () => {
    query.mockReset();
    const module: TestingModule = await Test.createTestingModule({
      controllers: [IdentitiesController],
      providers: [{ provide: PG_POOL, useValue: { query } as unknown as Pool }],
    }).overrideGuard(JwtAuthGuard).useValue({ canActivate: () => true }).compile();

    controller = module.get(IdentitiesController);
  });

  it('returns seeded records from PostgreSQL', async () => {
    const rows = [
      {
        id: 'id-1',
        external_ref: 'STU-0001',
        status: 'active',
        date_of_birth: '2003-05-15',
        khmer_name: 'សុខ ដារ៉ា',
        latin_name: 'Sok Dara',
      },
    ];
    query.mockResolvedValue({ rows });

    await expect(controller.list()).resolves.toEqual({
      success: true,
      data: rows,
      meta: { total: 1 },
    });
  });

  it('passes the authenticated organization and distinct IDs to the bulk delete query', async () => {
    const first = 'a1b2c3d4-1111-4111-9111-111111111111';
    const second = 'a1b2c3d4-2222-4222-9222-222222222222';
    const selection = { buffer: Buffer.from(JSON.stringify([first, first.toUpperCase(), second])) };
    query.mockResolvedValue({ rows: [{ id: first }] });

    await expect(controller.removeSelected(selection, request)).resolves.toEqual({
      success: true,
      data: { deletedIds: [first] },
    });
    expect(query).toHaveBeenCalledWith(expect.stringContaining('WHERE organization_id = $1'), ['org-1', [first, second]]);
  });

  it('rejects invalid identities before the bulk query runs', async () => {
    await expect(controller.removeSelected({ buffer: Buffer.from('["invalid"]') }, request))
      .rejects.toThrow('Provide a non-empty list of identity record IDs.');
    expect(query).not.toHaveBeenCalled();
  });
});
