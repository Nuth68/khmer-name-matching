import { Test, TestingModule } from '@nestjs/testing';
import { Pool } from 'pg';
import { JwtAuthGuard, type AuthenticatedRequest } from '../auth/jwt-auth.guard.js';
import { ROLES_KEY } from '../auth/roles.decorator.js';
import { PG_POOL } from '../database/database.module.js';
import { IdentitiesController } from './identities.controller.js';
import { IdentitySearchService } from './identity-search.service.js';

const ORG = '11111111-1111-4111-8111-111111111111';
const RECORD_ID = '33333333-3333-4333-8333-333333333331';

function requestFor(role: 'ADMIN' | 'SUPERADMIN' | 'REVIEWER' | 'VIEWER'): AuthenticatedRequest {
  return {
    user: { id: 'user-1', organizationId: ORG, role },
  } as AuthenticatedRequest;
}

function record(overrides: Record<string, unknown> = {}) {
  return {
    id: RECORD_ID,
    external_ref: 'STU-0001',
    status: 'active',
    date_of_birth: '2003-05-15',
    gender: 'female',
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-02T00:00:00Z',
    khmer_name: 'សុខ ដារ៉ា',
    latin_name: 'Sok Dara',
    ...overrides,
  };
}

describe('IdentitiesController', () => {
  let controller: IdentitiesController;
  const query = vi.fn();
  const clientQuery = vi.fn();
  const release = vi.fn();
  const connect = vi.fn();
  const search = vi.fn();

  beforeEach(async () => {
    query.mockReset();
    clientQuery.mockReset();
    release.mockReset();
    connect.mockReset();
    search.mockReset();
    query.mockResolvedValue({ rows: [] });
    clientQuery.mockResolvedValue({ rows: [] });
    connect.mockResolvedValue({ query: clientQuery, release });

    const module: TestingModule = await Test.createTestingModule({
      controllers: [IdentitiesController],
      providers: [
        { provide: PG_POOL, useValue: { query, connect } as unknown as Pool },
        { provide: IdentitySearchService, useValue: { search } },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get(IdentitiesController);
  });

  describe('list', () => {
    it('uses bounded defaults, a stable sort and the organization boundary', async () => {
      query
        .mockResolvedValueOnce({ rows: [{ total: 0 }] })
        .mockResolvedValueOnce({ rows: [] });

      await expect(controller.list({}, requestFor('ADMIN'))).resolves.toEqual({
        success: true,
        data: [],
        meta: { page: 1, limit: 20, total: 0, totalPages: 1 },
      });

      expect(query).toHaveBeenNthCalledWith(
        1,
        expect.stringContaining('COUNT(*)::int AS total'),
        [ORG],
      );
      expect(query.mock.calls[1][0]).toContain('ORDER BY r.created_at DESC, r.id ASC');
      expect(query.mock.calls[1][1]).toEqual([ORG, 20, 0]);
    });

    it('normalizes Khmer/Latin search terms and applies page and limit', async () => {
      query
        .mockResolvedValueOnce({ rows: [{ total: 1 }] })
        .mockResolvedValueOnce({ rows: [record()] });

      const result = await controller.list(
        { q: '  Sok   Dara ', page: '2', limit: '5' },
        requestFor('ADMIN'),
      );

      expect(query.mock.calls[0][0]).toContain('position($2 in n.normalized_full_name)');
      expect(query.mock.calls[0][1]).toEqual([ORG, 'sok dara']);
      expect(query.mock.calls[1][1]).toEqual([ORG, 'sok dara', 5, 5]);
      expect(result.meta).toEqual({ page: 2, limit: 5, total: 1, totalPages: 1 });
    });

    it('returns a viewer-safe projection', async () => {
      query
        .mockResolvedValueOnce({ rows: [{ total: 1 }] })
        .mockResolvedValueOnce({ rows: [record()] });

      const result = await controller.list({}, requestFor('VIEWER'));

      expect(result.data[0]).toMatchObject({
        external_ref: 'STU-0001',
        date_of_birth: '2003',
        gender: null,
        khmer_name: 'សុខ ដារ៉ា',
      });
    });

    it('rejects unbounded or malformed pagination before querying', async () => {
      await expect(controller.list({ limit: '101' }, requestFor('ADMIN'))).rejects.toThrow(
        'limit must be an integer',
      );
      await expect(controller.list({ page: 'abc' }, requestFor('ADMIN'))).rejects.toThrow(
        'page must be an integer',
      );
      await expect(controller.list({ unexpected: 'x' }, requestFor('ADMIN'))).rejects.toThrow(
        'Unexpected query parameter',
      );
      expect(query).not.toHaveBeenCalled();
    });

    it('prevents non-admins from filtering archived records', async () => {
      await expect(
        controller.list({ status: 'inactive' }, requestFor('REVIEWER')),
      ).rejects.toThrow('Archived records require administrator access.');
      expect(query).not.toHaveBeenCalled();
    });

    it('allows admins to filter archived records', async () => {
      query
        .mockResolvedValueOnce({ rows: [{ total: 0 }] })
        .mockResolvedValueOnce({ rows: [] });

      await controller.list({ status: 'inactive' }, requestFor('ADMIN'));

      expect(query.mock.calls[0][0]).toContain('r.status = $2');
      expect(query.mock.calls[0][1]).toEqual([ORG, 'inactive']);
    });
  });

  it('delegates intelligent search to the search service', async () => {
    const request = requestFor('VIEWER');
    const response = {
      success: true,
      data: [],
      meta: { page: 1, limit: 20, total: 0, totalPages: 1 },
    };
    search.mockResolvedValue(response);

    await expect(controller.search({ q: 'sok' }, request)).resolves.toBe(response);
    expect(search).toHaveBeenCalledWith(request, { q: 'sok' });
  });

  describe('detail', () => {
    it('returns one record scoped to the organization', async () => {
      query.mockResolvedValueOnce({ rows: [record()] });

      await expect(controller.detail('STU-0001', requestFor('REVIEWER'))).resolves.toMatchObject({
        success: true,
        data: { id: RECORD_ID, external_ref: 'STU-0001' },
      });
      expect(query).toHaveBeenCalledWith(expect.stringContaining('r.organization_id = $1'), [
        ORG,
        'STU-0001',
      ]);
    });

    it('returns 404 for missing records and for archived records to non-admins', async () => {
      query.mockResolvedValueOnce({ rows: [] });
      await expect(controller.detail(RECORD_ID, requestFor('ADMIN'))).rejects.toThrow(
        'Identity record not found.',
      );

      query.mockResolvedValueOnce({ rows: [record({ status: 'inactive' })] });
      await expect(controller.detail(RECORD_ID, requestFor('REVIEWER'))).rejects.toThrow(
        'Identity record not found.',
      );
    });

    it('lets admins read archived records with the full permitted fields', async () => {
      query.mockResolvedValueOnce({ rows: [record({ status: 'inactive' })] });

      await expect(controller.detail(RECORD_ID, requestFor('ADMIN'))).resolves.toMatchObject({
        data: { status: 'inactive', date_of_birth: '2003-05-15', gender: 'female' },
      });
    });

    it('rejects identifiers outside the UUID/external-reference format', async () => {
      await expect(controller.detail('bad id!', requestFor('ADMIN'))).rejects.toThrow(
        'Record identifier must be',
      );
      expect(query).not.toHaveBeenCalled();
    });
  });

  describe('create', () => {
    it('validates, generates an immutable reference and scopes the insert', async () => {
      query.mockResolvedValueOnce({ rows: [record()] });

      await expect(
        controller.create(
          { khmer_name: 'សុខ ដារ៉ា', latin_name: 'Sok Dara', date_of_birth: '2003-05-15' },
          requestFor('ADMIN'),
        ),
      ).resolves.toEqual({ success: true, data: record() });

      const [sql, params] = query.mock.calls[0] as [string, unknown[]];
      expect(sql).toContain('INSERT INTO identity_records');
      expect(params[0]).toBe(ORG);
      expect(params[1]).toMatch(/^KID-/);
      expect(params[4]).toBe('user-1');
      expect(params[5]).toBe('សុខ ដារ៉ា');
    });

    it('rejects unknown fields, non-string values and non-Khmer names', async () => {
      await expect(
        controller.create({ khmer_name: 'សុខ ដារ៉ា', admin: 'true' }, requestFor('ADMIN')),
      ).rejects.toThrow('Unexpected field');
      await expect(
        controller.create({ khmer_name: 123 }, requestFor('ADMIN')),
      ).rejects.toThrow('khmer_name must be a string');
      await expect(
        controller.create({ khmer_name: 'Sok Dara' }, requestFor('ADMIN')),
      ).rejects.toThrow('must contain Khmer script');
      expect(query).not.toHaveBeenCalled();
    });
  });

  describe('update', () => {
    it('merges and validates fields, then updates the record and name rows', async () => {
      const updated = record({ latin_name: 'Sok Dara Updated' });
      clientQuery
        .mockResolvedValueOnce({ rows: [] }) // BEGIN
        .mockResolvedValueOnce({ rows: [record()] }) // SELECT ... FOR UPDATE
        .mockResolvedValueOnce({ rows: [], rowCount: 1 }) // UPDATE identity_records
        .mockResolvedValueOnce({ rows: [], rowCount: 0 }) // demote non-Khmer primary
        .mockResolvedValueOnce({ rows: [], rowCount: 1 }) // UPDATE khmer name
        .mockResolvedValueOnce({ rows: [], rowCount: 1 }) // UPDATE latin name
        .mockResolvedValueOnce({ rows: [updated] }); // SELECT updated record

      await expect(
        controller.update('STU-0001', { latin_name: 'Sok Dara Updated' }, requestFor('ADMIN')),
      ).resolves.toEqual({ success: true, data: updated });

      expect(clientQuery).toHaveBeenCalledWith('BEGIN');
      expect(clientQuery.mock.calls[1][0]).toContain('FOR UPDATE');
      expect(clientQuery).toHaveBeenCalledWith('COMMIT');
      expect(release).toHaveBeenCalled();
    });

    it('rolls back and returns 404 when the record is missing', async () => {
      clientQuery
        .mockResolvedValueOnce({ rows: [] }) // BEGIN
        .mockResolvedValueOnce({ rows: [] }); // SELECT

      await expect(
        controller.update(RECORD_ID, { latin_name: 'X' }, requestFor('ADMIN')),
      ).rejects.toThrow('Identity record not found.');
      expect(clientQuery).toHaveBeenCalledWith('ROLLBACK');
      expect(release).toHaveBeenCalled();
    });

    it('rejects an empty update before opening a transaction', async () => {
      await expect(controller.update(RECORD_ID, {}, requestFor('ADMIN'))).rejects.toThrow(
        'at least one identity field',
      );
      expect(connect).not.toHaveBeenCalled();
    });
  });

  describe('soft delete, restore and bulk delete', () => {
    it('archives instead of permanently deleting', async () => {
      query.mockResolvedValueOnce({
        rows: [{ id: RECORD_ID, external_ref: 'STU-0001', status: 'inactive' }],
      });

      await expect(controller.remove('STU-0001', requestFor('ADMIN'))).resolves.toEqual({
        success: true,
        data: {
          id: RECORD_ID,
          externalRef: 'STU-0001',
          status: 'inactive',
          archived: true,
        },
      });
      expect(query.mock.calls[0][0]).toContain("SET status = 'inactive'");
      expect(query.mock.calls[0][0]).not.toContain('DELETE FROM identity_records');
    });

    it('returns 404 when archiving a missing record', async () => {
      query.mockResolvedValueOnce({ rows: [] });
      await expect(controller.remove(RECORD_ID, requestFor('ADMIN'))).rejects.toThrow(
        'Identity record not found.',
      );
    });

    it('restores an archived record', async () => {
      query.mockResolvedValueOnce({
        rows: [{ id: RECORD_ID, external_ref: 'STU-0001', status: 'active' }],
      });

      await expect(controller.restore('STU-0001', requestFor('ADMIN'))).resolves.toEqual({
        success: true,
        data: {
          id: RECORD_ID,
          externalRef: 'STU-0001',
          status: 'active',
          restored: true,
        },
      });
    });

    it('rejects restoring a record that is not archived', async () => {
      query
        .mockResolvedValueOnce({ rows: [] }) // UPDATE ... AND status = 'inactive'
        .mockResolvedValueOnce({ rows: [record({ status: 'active' })] }); // existence check

      await expect(controller.restore(RECORD_ID, requestFor('ADMIN'))).rejects.toThrow(
        'Only archived records can be restored.',
      );
    });

    it('soft-deletes a deduplicated selection', async () => {
      const first = 'a1b2c3d4-1111-4111-9111-111111111111';
      const second = 'a1b2c3d4-2222-4222-9222-222222222222';
      query.mockResolvedValueOnce({ rows: [{ id: first }] });

      await expect(
        controller.removeSelected(
          { buffer: Buffer.from(JSON.stringify([first, first.toUpperCase(), second])) },
          requestFor('ADMIN'),
        ),
      ).resolves.toEqual({ success: true, data: { deletedIds: [first] } });

      expect(query).toHaveBeenCalledWith(expect.stringContaining("SET status = 'inactive'"), [
        ORG,
        [first, second],
        'user-1',
      ]);
    });

    it('rejects invalid selections before the bulk query runs', async () => {
      await expect(
        controller.removeSelected({ buffer: Buffer.from('["invalid"]') }, requestFor('ADMIN')),
      ).rejects.toThrow('Provide a non-empty list of identity record IDs.');
      expect(query).not.toHaveBeenCalled();
    });
  });

  it('protects every mutation with the ADMIN/SUPERADMIN role policy', () => {
    const handler = (method: string) =>
      Object.getOwnPropertyDescriptor(IdentitiesController.prototype, method)?.value;
    for (const method of ['create', 'update', 'remove', 'archive', 'restore', 'export', 'removeSelected']) {
      expect(Reflect.getMetadata(ROLES_KEY, handler(method))).toEqual([
        'SUPERADMIN',
        'ADMIN',
      ]);
    }
    expect(Reflect.getMetadata(ROLES_KEY, handler('list'))).toBeUndefined();
    expect(Reflect.getMetadata(ROLES_KEY, handler('detail'))).toBeUndefined();
  });
});
