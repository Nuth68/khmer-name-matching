import { ServiceUnavailableException } from '@nestjs/common';
import { Pool } from 'pg';
import type { AuthenticatedRequest } from '../auth/jwt-auth.guard.js';
import { NlpService, type NlpCompareResult } from '../nlp/nlp.service.js';
import { IdentitySearchService } from './identity-search.service.js';

const ORG = '11111111-1111-4111-8111-111111111111';

function requestFor(role: 'ADMIN' | 'REVIEWER' | 'VIEWER' = 'ADMIN'): AuthenticatedRequest {
  return { user: { id: 'user-1', organizationId: ORG, role } } as AuthenticatedRequest;
}

function recordRow(id: string, overrides: Record<string, unknown> = {}) {
  return {
    id,
    external_ref: `REF-${id}`,
    status: 'active',
    date_of_birth: '2003-05-15',
    gender: 'female',
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-02T00:00:00Z',
    ...overrides,
  };
}

function nameRow(
  recordId: string,
  fullName: string,
  script: 'khmer' | 'latin' | 'mixed' | 'unknown',
  overrides: Record<string, unknown> = {},
) {
  return {
    identity_record_id: recordId,
    id: `name-${recordId}-${script}-${fullName}`,
    script,
    name_type: script === 'khmer' ? 'primary' : 'transliteration',
    full_name: fullName,
    normalized_full_name: fullName.toLowerCase(),
    is_primary: script === 'khmer',
    ...overrides,
  };
}

function comparison(score: number | null, method = 'hybrid-xgboost'): NlpCompareResult {
  return {
    score,
    explanation: 'Fictional comparison evidence.',
    distance: null,
    maxLength: null,
    method: method as NlpCompareResult['method'],
    matchedVariant: null,
    variantType: null,
    dictionaryEntry: null,
  };
}

function nlpResult(name: string, candidates: Array<[string, number | null]>) {
  return {
    name,
    results: candidates.map(([candidateName, score]) => ({
      candidateName,
      comparison: comparison(score),
    })),
    decision: 'review',
    note: 'Similarity evidence is for review only.',
  };
}

describe('IdentitySearchService', () => {
  const query = vi.fn();
  const checkDuplicates = vi.fn();
  let service: IdentitySearchService;

  beforeEach(() => {
    query.mockReset();
    checkDuplicates.mockReset();
    query.mockResolvedValue({ rows: [] });
    service = new IdentitySearchService(
      { query } as unknown as Pool,
      { checkDuplicates } as unknown as NlpService,
    );
  });

  it('returns an exact match with a viewer-safe projection without calling NLP', async () => {
    const row = recordRow('rec-1');
    query
      .mockResolvedValueOnce({ rows: [row] })
      .mockResolvedValueOnce({
        rows: [nameRow('rec-1', 'សុខ ដារ៉ា', 'khmer'), nameRow('rec-1', 'Sok Dara', 'latin')],
      });

    const result = await service.search(
      requestFor('VIEWER'),
      { q: 'សុខ ដារ៉ា', mode: 'exact' },
    );

    expect(result.data[0]).toMatchObject({
      id: 'rec-1',
      khmer_name: 'សុខ ដារ៉ា',
      latin_name: 'Sok Dara',
      match_score: 100,
      match_type: 'exact',
      match_method: 'exact',
      date_of_birth: '2003',
      gender: null,
    });
    expect(result.meta).toMatchObject({
      mode: 'exact',
      matchingStatus: 'not_requested',
      total: 1,
      page: 1,
      limit: 20,
    });
    expect(checkDuplicates).not.toHaveBeenCalled();
  });

  it('ranks fuzzy Khmer and cross-script Latin matches and paginates after ranking', async () => {
    query
      .mockResolvedValueOnce({ rows: [] }) // exact
      .mockResolvedValueOnce({
        rows: [recordRow('rec-1'), recordRow('rec-2'), recordRow('rec-3')],
      }) // fuzzy pool
      .mockResolvedValueOnce({
        rows: [
          nameRow('rec-1', 'សុខ ដារ៉ា', 'khmer'),
          nameRow('rec-2', 'Sok Dara', 'latin'),
          nameRow('rec-3', 'Som Dara', 'latin'),
        ],
      });
    checkDuplicates.mockResolvedValue(
      nlpResult('សុខ ដារ៉ា', [
        ['សុខ ដារ៉ា', 90],
        ['Sok Dara', 95],
        ['Som Dara', 20],
      ]),
    );

    const result = await service.search(requestFor(), { q: 'សុខ ដារ៉ា', page: '1', limit: '2' });

    expect(result.data.map((row) => row.id)).toEqual(['rec-2', 'rec-1']);
    expect(result.data[0]).toMatchObject({
      match_score: 95,
      match_type: 'cross_script',
      matched_name: 'Sok Dara',
    });
    expect(result.data[1]).toMatchObject({ match_score: 90, match_type: 'khmer' });
    expect(result.meta).toMatchObject({
      total: 3,
      totalPages: 2,
      page: 1,
      limit: 2,
      matchingStatus: 'available',
      candidatesEvaluated: 3,
    });
    expect(checkDuplicates).toHaveBeenCalledWith('សុខ ដារ៉ា', [
      'សុខ ដារ៉ា',
      'Sok Dara',
      'Som Dara',
    ]);
  });

  it('applies status, script and minimum-score filters', async () => {
    query
      .mockResolvedValueOnce({ rows: [] }) // exact
      .mockResolvedValueOnce({ rows: [recordRow('rec-1'), recordRow('rec-2')] }) // fuzzy
      .mockResolvedValueOnce({
        rows: [nameRow('rec-1', 'Sok Dara', 'latin'), nameRow('rec-2', 'Sokha Dara', 'latin')],
      });
    checkDuplicates.mockResolvedValue(
      nlpResult('sok', [
        ['Sok Dara', 85],
        ['Sokha Dara', 60],
      ]),
    );

    const result = await service.search(requestFor(), {
      q: 'sok',
      status: 'active',
      script: 'latin',
      minScore: '80',
    });

    expect(result.data.map((row) => row.id)).toEqual(['rec-1']);
    expect(result.meta.total).toBe(1);
    expect(query.mock.calls[0][1]).toEqual([ORG, 'active', 'latin', 'sok', 101]);
    expect(query.mock.calls[0][0]).toContain('sn.script = $3');
  });

  it('keeps exact matches and marks fuzzy matching unavailable when NLP is down', async () => {
    query
      .mockResolvedValueOnce({ rows: [recordRow('rec-1')] }) // exact
      .mockResolvedValueOnce({ rows: [recordRow('rec-2')] }) // fuzzy
      .mockResolvedValueOnce({
        rows: [nameRow('rec-1', 'សុខ ដារ៉ា', 'khmer'), nameRow('rec-2', 'Sok Dara', 'latin')],
      });
    checkDuplicates.mockRejectedValue(new ServiceUnavailableException('NLP unavailable'));

    const result = await service.search(requestFor(), { q: 'សុខ ដារ៉ា' });

    expect(result.data.map((row) => row.id)).toEqual(['rec-1']);
    expect(result.data[0].match_score).toBe(100);
    expect(result.meta.matchingStatus).toBe('unavailable');
  });

  it('represents a null matcher score as unavailable instead of zero', async () => {
    query
      .mockResolvedValueOnce({ rows: [] }) // exact
      .mockResolvedValueOnce({ rows: [recordRow('rec-1')] }) // fuzzy
      .mockResolvedValueOnce({ rows: [nameRow('rec-1', 'Sok Dara', 'latin')] });
    checkDuplicates.mockResolvedValue(nlpResult('sok', [['Sok Dara', null]]));

    const result = await service.search(requestFor(), { q: 'sok' });

    expect(result.data).toEqual([]);
    expect(result.meta).toMatchObject({
      matchingStatus: 'unavailable',
      unavailableComparisons: 1,
    });
  });

  it('returns a bounded empty result set when nothing matches', async () => {
    query
      .mockResolvedValueOnce({ rows: [] }) // exact
      .mockResolvedValueOnce({ rows: [] }); // fuzzy

    const result = await service.search(requestFor(), { q: 'nobody' });

    expect(result.data).toEqual([]);
    expect(result.meta).toMatchObject({
      total: 0,
      totalPages: 1,
      matchingStatus: 'available',
      candidatesEvaluated: 0,
      truncated: false,
    });
    expect(checkDuplicates).not.toHaveBeenCalled();
  });

  it('rejects missing or invalid search terms before querying', async () => {
    await expect(service.search(requestFor(), {})).rejects.toThrow('q is required');
    await expect(service.search(requestFor(), { q: 'x', minScore: '101' })).rejects.toThrow(
      'minScore must be an integer',
    );
    await expect(service.search(requestFor(), { q: 'x', mode: 'fuzzy' })).rejects.toThrow(
      'mode must be intelligent or exact',
    );
    expect(query).not.toHaveBeenCalled();
  });
});
