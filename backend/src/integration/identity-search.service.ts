import { HttpException, Inject, Injectable } from '@nestjs/common';
import { Pool } from 'pg';
import type { AuthenticatedRequest } from '../auth/jwt-auth.guard.js';
import { PG_POOL } from '../database/database.module.js';
import {
  NlpService,
  type NlpDuplicateCheckResult,
} from '../nlp/nlp.service.js';
import {
  canSeeArchived,
  parseSearchQuery,
  redactIdentityForRole,
  type IdentitySearchQuery,
} from './identity-input.js';

/** Maximum records pulled from PostgreSQL and evaluated per search. */
export const SEARCH_CANDIDATE_LIMIT = 100;
/** The internal NLP duplicate-check contract accepts at most 50 names. */
const NLP_BATCH_SIZE = 50;

const RECORD_COLUMNS = `
  r.id, r.external_ref, r.status, to_char(r.date_of_birth, 'YYYY-MM-DD') AS date_of_birth,
  r.gender, r.created_at, r.updated_at
`;

export type MatchType =
  | 'exact'
  | 'khmer'
  | 'latin'
  | 'cross_script'
  | 'mixed'
  | 'unknown';

export type MatchingStatus = 'available' | 'unavailable' | 'not_requested';

export interface SearchRecordRow {
  id: string;
  external_ref: string | null;
  status: string;
  date_of_birth: string | null;
  gender: string | null;
  created_at: string | Date;
  updated_at: string | Date;
}

interface NameRow {
  identity_record_id: string;
  id: string;
  script: string;
  name_type: string;
  full_name: string;
  normalized_full_name: string;
  is_primary: boolean;
}

interface BestMatch {
  score: number | null;
  name: string | null;
  method: string | null;
  type: MatchType;
}

interface WorkingRecord {
  row: SearchRecordRow;
  names: NameRow[];
  best: BestMatch;
}

export interface RankedSearchRecord extends SearchRecordRow {
  khmer_name: string | null;
  latin_name: string | null;
  match_score: number;
  match_type: MatchType;
  matched_name: string | null;
  match_method: string | null;
}

function scriptKind(value: string): 'khmer' | 'latin' | 'mixed' | 'unknown' {
  const hasKhmer = /[\u1780-\u17ff]/u.test(value);
  const hasLatin = /\p{Script=Latin}/u.test(value);
  if (hasKhmer && hasLatin) return 'mixed';
  if (hasKhmer) return 'khmer';
  if (hasLatin) return 'latin';
  return 'unknown';
}

function classifyMatch(query: string, candidateScript: string): MatchType {
  const queryScript = scriptKind(query);
  if (queryScript === 'mixed' || candidateScript === 'mixed') return 'mixed';
  if (
    (queryScript === 'khmer' && candidateScript === 'latin') ||
    (queryScript === 'latin' && candidateScript === 'khmer')
  ) {
    return 'cross_script';
  }
  if (queryScript === 'khmer' && candidateScript === 'khmer') return 'khmer';
  if (queryScript === 'latin' && candidateScript === 'latin') return 'latin';
  return 'unknown';
}

function primaryKhmerName(names: NameRow[]): string | null {
  return (
    names.find((name) => name.script === 'khmer' && name.name_type === 'primary')?.full_name ??
    names.find((name) => name.script === 'khmer')?.full_name ??
    null
  );
}

function primaryLatinName(names: NameRow[]): string | null {
  return names.find((name) => name.script === 'latin')?.full_name ?? null;
}

function appendAccessFilters(
  query: IdentitySearchQuery,
  organizationId: string,
): { conditions: string[]; params: unknown[] } {
  const params: unknown[] = [organizationId];
  const conditions = ['r.organization_id = $1'];

  if (query.status) {
    params.push(query.status);
    conditions.push(`r.status = $${params.length}`);
  } else {
    conditions.push(`r.status <> 'inactive'`);
  }

  if (query.script) {
    params.push(query.script);
    conditions.push(`EXISTS (
      SELECT 1 FROM identity_names sn
      WHERE sn.identity_record_id = r.id AND sn.script = $${params.length}
    )`);
  }

  return { conditions, params };
}

@Injectable()
export class IdentitySearchService {
  constructor(
    @Inject(PG_POOL) private readonly pool: Pool,
    private readonly nlp: NlpService,
  ) {}

  async search(request: AuthenticatedRequest, rawQuery: Record<string, unknown>) {
    const query = parseSearchQuery(rawQuery, {
      canSeeArchived: canSeeArchived(request.user.role),
    });
    const organizationId = request.user.organizationId;

    const exactQuery = appendAccessFilters(query, organizationId);
    exactQuery.params.push(query.q);
    const queryIndex = exactQuery.params.length;
    exactQuery.conditions.push(`(
      r.id::text = $${queryIndex}
      OR lower(coalesce(r.external_ref, '')) = $${queryIndex}
      OR EXISTS (
        SELECT 1 FROM identity_names n
        WHERE n.identity_record_id = r.id
          AND (n.normalized_full_name = $${queryIndex} OR lower(n.full_name) = $${queryIndex})
      )
    )`);
    exactQuery.params.push(SEARCH_CANDIDATE_LIMIT + 1);

    const exactResult = await this.pool.query<SearchRecordRow>(
      `SELECT ${RECORD_COLUMNS}
       FROM identity_records r
       WHERE ${exactQuery.conditions.join(' AND ')}
       ORDER BY r.external_ref ASC NULLS LAST, r.id ASC
       LIMIT $${exactQuery.params.length}`,
      exactQuery.params,
    );

    let truncated = exactResult.rows.length > SEARCH_CANDIDATE_LIMIT;
    const exactRecords = exactResult.rows.slice(0, SEARCH_CANDIDATE_LIMIT);
    const remaining = SEARCH_CANDIDATE_LIMIT - exactRecords.length;

    let fuzzyRecords: SearchRecordRow[] = [];
    if (query.mode === 'intelligent' && remaining > 0) {
      const fuzzyQuery = appendAccessFilters(query, organizationId);
      if (exactRecords.length > 0) {
        fuzzyQuery.params.push(exactRecords.map((row) => row.id));
        fuzzyQuery.conditions.push(`NOT (r.id = ANY($${fuzzyQuery.params.length}::uuid[]))`);
      }
      fuzzyQuery.params.push(remaining + 1);

      const fuzzyResult = await this.pool.query<SearchRecordRow>(
        `SELECT ${RECORD_COLUMNS}
         FROM identity_records r
         WHERE ${fuzzyQuery.conditions.join(' AND ')}
         ORDER BY r.created_at DESC, r.id ASC
         LIMIT $${fuzzyQuery.params.length}`,
        fuzzyQuery.params,
      );
      truncated = truncated || fuzzyResult.rows.length > remaining;
      fuzzyRecords = fuzzyResult.rows.slice(0, remaining);
    }

    const records = new Map<string, WorkingRecord>();
    for (const row of [...exactRecords, ...fuzzyRecords]) {
      records.set(row.id, {
        row,
        names: [],
        best: { score: null, name: null, method: null, type: 'unknown' },
      });
    }

    if (records.size > 0) {
      const nameResult = await this.pool.query<NameRow>(
        `SELECT identity_record_id, id, script, name_type, full_name,
                normalized_full_name, is_primary
         FROM identity_names
         WHERE identity_record_id = ANY($1::uuid[])
         ORDER BY identity_record_id, is_primary DESC, created_at ASC, id ASC`,
        [[...records.keys()]],
      );
      for (const name of nameResult.rows) {
        records.get(name.identity_record_id)?.names.push(name);
      }
    }

    for (const row of exactRecords) {
      const record = records.get(row.id);
      if (!record) continue;
      const exactName = record.names.find(
        (name) =>
          name.normalized_full_name === query.q || name.full_name.toLowerCase() === query.q,
      );
      record.best = {
        score: 100,
        name: exactName?.full_name ?? row.external_ref ?? row.id,
        method: 'exact',
        type: 'exact',
      };
    }

    const nameOwners = new Map<string, NameRow[]>();
    if (query.mode === 'intelligent') {
      for (const record of records.values()) {
        if (record.best.type === 'exact') continue;
        for (const name of record.names) {
          if (!['khmer', 'latin', 'mixed'].includes(name.script)) continue;
          if (!name.full_name || Array.from(name.full_name).length > 150) continue;
          const owners = nameOwners.get(name.full_name) ?? [];
          owners.push(name);
          nameOwners.set(name.full_name, owners);
        }
      }
    }

    const uniqueNames = [...nameOwners.keys()];
    let matchingStatus: MatchingStatus =
      query.mode === 'exact' || uniqueNames.length === 0 ? 'not_requested' : 'available';
    if (query.mode === 'intelligent' && uniqueNames.length === 0) {
      matchingStatus = 'available';
    }
    let unavailableComparisons = 0;
    let scoredComparisons = 0;

    for (let start = 0; start < uniqueNames.length; start += NLP_BATCH_SIZE) {
      const batch = uniqueNames.slice(start, start + NLP_BATCH_SIZE);
      let result: NlpDuplicateCheckResult;
      try {
        result = await this.nlp.checkDuplicates(query.q, batch);
      } catch (error) {
        // Keep exact matches and any scores already computed, but never invent a
        // fuzzy score when the matcher is down.
        if (error instanceof HttpException && error.getStatus() >= 500) {
          matchingStatus = 'unavailable';
          break;
        }
        throw error;
      }

      for (const item of result.results) {
        if (item.score === null) unavailableComparisons += 1;
        else scoredComparisons += 1;

        const owners = nameOwners.get(item.candidate);
        if (!owners) continue;
        for (const owner of owners) {
          const record = records.get(owner.identity_record_id);
          if (!record || record.best.type === 'exact') continue;
          this.considerComparison(
            record,
            query.q,
            owner.script,
            item.candidate,
            item.score,
            item.matchedBy,
          );
        }
      }
    }

    if (
      matchingStatus === 'available' &&
      unavailableComparisons > 0 &&
      scoredComparisons === 0
    ) {
      matchingStatus = 'unavailable';
    }

    const ranked: RankedSearchRecord[] = [];
    for (const record of records.values()) {
      if (record.best.score === null || record.best.score < query.minScore) continue;
      ranked.push({
        ...record.row,
        khmer_name: primaryKhmerName(record.names),
        latin_name: primaryLatinName(record.names),
        match_score: record.best.score,
        match_type: record.best.type,
        matched_name: record.best.name,
        match_method: record.best.method,
      });
    }

    ranked.sort(
      (left, right) =>
        right.match_score - left.match_score ||
        Number(right.match_type === 'exact') - Number(left.match_type === 'exact') ||
        (left.external_ref ?? '').localeCompare(right.external_ref ?? '') ||
        left.id.localeCompare(right.id),
    );

    const total = ranked.length;
    const pageRows = ranked.slice(query.offset, query.offset + query.limit);

    return {
      success: true,
      data: pageRows.map((row) => redactIdentityForRole(row, request.user.role)),
      meta: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.limit)),
        mode: query.mode,
        matchingStatus,
        candidateLimit: SEARCH_CANDIDATE_LIMIT,
        candidatesEvaluated: records.size,
        unavailableComparisons,
        truncated,
      },
    };
  }

  private considerComparison(
    record: WorkingRecord,
    query: string,
    candidateScript: string,
    candidateName: string,
    score: number | null,
    method: string,
  ): void {
    if (score === null) return;
    if (record.best.score !== null && score <= record.best.score) return;
    record.best = {
      score,
      name: candidateName,
      method,
      type: classifyMatch(query, candidateScript),
    };
  }
}
