import { Test, TestingModule } from '@nestjs/testing';
import { Pool } from 'pg';
import { PG_POOL } from '../database/database.module.js';
import { IdentitiesController } from './identities.controller.js';

describe('IdentitiesController', () => {
  let controller: IdentitiesController;
  const query = vi.fn();

  beforeEach(async () => {
    query.mockReset();
    const module: TestingModule = await Test.createTestingModule({
      controllers: [IdentitiesController],
      providers: [{ provide: PG_POOL, useValue: { query } as unknown as Pool }],
    }).compile();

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
});
