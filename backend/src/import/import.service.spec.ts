import { BadRequestException } from '@nestjs/common';
import { Pool } from 'pg';
import { describe, expect, it, vi } from 'vitest';
import { ImportService } from './import.service.js';

describe('ImportService duplicate merge plan', () => {
  it('merges approved rows and imports the remaining rows in one transaction', async () => {
    const query = vi.fn().mockImplementation(async (sql: string) => {
      if (sql.includes('SELECT r.id, r.external_ref')) {
        return {
          rows: [
            {
              id: 'saved-id',
              external_ref: 'SAVED-1',
              date_of_birth: '2000-01-01',
              gender: 'male',
              khmer_name: 'សុខ ដារ៉ា',
              khmer_name_id: 'saved-khmer-name-id',
              latin_name: null,
              latin_name_id: null,
            },
          ],
        };
      }
      if (sql.startsWith('SELECT id FROM identity_records')) return { rows: [] };
      if (sql.startsWith('INSERT INTO identity_records')) return { rows: [{ id: 'new-id' }] };
      return { rows: [] };
    });
    const release = vi.fn();
    const pool = {
      connect: vi.fn().mockResolvedValue({ query, release }),
    } as unknown as Pool;
    const service = new ImportService(pool);
    const csv = Buffer.from(
      [
        'external_ref,khmer_name,latin_name,date_of_birth,gender',
        'NEW-1,ចាន់ ធីតា,,,',
        'NEW-2,សុខ ដារ៉ា,Sok Dara,1998-02-03,female',
      ].join('\n'),
    );

    const summary = await service.importCsv(
      csv,
      { id: 'admin-id', organizationId: 'org-id' },
      'students.csv',
      {
        skipRows: [3],
        rowOverrides: [
          {
            rowNumber: 2,
            values: { external_ref: 'NEW-1', latin_name: 'Chan Thida' },
          },
        ],
        existingUpdates: [
          {
            identifier: 'SAVED-1',
            values: { latin_name: 'Sok Dara', date_of_birth: '1990-03-04' },
          },
        ],
      },
    );

    expect(summary).toEqual({
      totalRows: 2,
      acceptedCount: 1,
      rejectedCount: 0,
      mergedCount: 1,
      rejectedRows: [],
    });
    const existingUpdate = query.mock.calls.find(([sql]) =>
      String(sql).includes('SET date_of_birth = $3'),
    );
    expect(existingUpdate?.[1]).toEqual([
      'saved-id',
      'org-id',
      '1990-03-04',
      'male',
      'admin-id',
    ]);
    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO identity_names'),
      expect.arrayContaining(['new-id', 'Chan Thida']),
    );
    expect(query).toHaveBeenCalledWith('COMMIT');
    expect(release).toHaveBeenCalledOnce();
  });

  it('replaces selected values on an existing record without changing its external reference', async () => {
    const query = vi.fn().mockImplementation(async (sql: string) => {
      if (sql.includes('SELECT r.id, r.external_ref')) {
        return {
          rows: [
            {
              id: 'saved-id',
              external_ref: 'SAVED-1',
              date_of_birth: '2000-01-01',
              gender: 'male',
              khmer_name: 'សុខ ដារ៉ា',
              khmer_name_id: 'saved-khmer-name-id',
              latin_name: 'Sokh Dara',
              latin_name_id: 'saved-latin-name-id',
            },
          ],
        };
      }
      return { rows: [] };
    });
    const release = vi.fn();
    const pool = {
      connect: vi.fn().mockResolvedValue({ query, release }),
    } as unknown as Pool;
    const service = new ImportService(pool);

    await service.importCsv(
      Buffer.from('external_ref,khmer_name,latin_name\nNEW-1,សុខ ដារ៉ា,Sok Dara\n'),
      { id: 'admin-id', organizationId: 'org-id' },
      'students.csv',
      {
        skipRows: [2],
        rowOverrides: [],
        existingUpdates: [
          {
            identifier: 'SAVED-1',
            values: {
              khmer_name: 'សុខ ដារ៉ា',
              latin_name: 'Sok Dara',
              date_of_birth: '1990-03-04',
              gender: 'female',
            },
          },
        ],
      },
    );

    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('SET date_of_birth = $3'),
      ['saved-id', 'org-id', '1990-03-04', 'female', 'admin-id'],
    );
    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('SET full_name = $2, normalized_full_name = $3'),
      ['saved-khmer-name-id', 'សុខ ដារ៉ា', 'សុខ ដារ៉ា'.toLowerCase(), 'saved-id'],
    );
    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('SET full_name = $2, normalized_full_name = $3'),
      ['saved-latin-name-id', 'Sok Dara', 'sok dara', 'saved-id'],
    );
    expect(
      query.mock.calls.some(([sql]) =>
        String(sql).includes('SET external_ref'),
      ),
    ).toBe(false);
    expect(query).toHaveBeenCalledWith('COMMIT');
    expect(release).toHaveBeenCalledOnce();
  });

  it('rolls back if an approved saved-record merge target no longer exists', async () => {
    const query = vi.fn().mockResolvedValue({ rows: [] });
    const release = vi.fn();
    const pool = {
      connect: vi.fn().mockResolvedValue({ query, release }),
    } as unknown as Pool;
    const service = new ImportService(pool);
    const csv = Buffer.from('external_ref,khmer_name\nNEW-1,សុខ ដារ៉ា\n');

    await expect(
      service.importCsv(
        csv,
        { id: 'admin-id', organizationId: 'org-id' },
        'students.csv',
        {
          skipRows: [2],
          rowOverrides: [],
          existingUpdates: [{ identifier: 'MISSING', values: { latin_name: 'Sok Dara' } }],
        },
      ),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(query).toHaveBeenCalledWith('ROLLBACK');
    expect(query).not.toHaveBeenCalledWith('COMMIT');
    expect(release).toHaveBeenCalledOnce();
  });
});
