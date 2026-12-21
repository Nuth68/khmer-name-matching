import { BadRequestException, ForbiddenException } from '@nestjs/common';
import type { BackendRole } from '../auth/auth.crypto.js';
import { validateCsvIdentityRow, type ValidatedIdentityCsvRow } from '../import/import.dto.js';

export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 100;
export const MAX_SEARCH_LENGTH = 150;
export const IDENTITY_STATUSES = ['active', 'review', 'merged', 'inactive'] as const;
export type IdentityStatus = (typeof IDENTITY_STATUSES)[number];

const UUID_RE = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;
const EXTERNAL_REF_RE = /^[A-Za-z0-9._:-]{1,64}$/;
const CONTROL_CHARS_RE = /\p{Cc}/u;
const LIST_QUERY_FIELDS = new Set(['page', 'limit', 'q', 'status']);
const SEARCH_QUERY_FIELDS = new Set([...LIST_QUERY_FIELDS, 'script', 'minScore', 'mode']);
export const SEARCH_SCRIPTS = ['khmer', 'latin', 'mixed'] as const;
export type SearchScript = (typeof SEARCH_SCRIPTS)[number];
export type SearchMode = 'intelligent' | 'exact';
const IDENTITY_BODY_FIELDS = new Set(['khmer_name', 'latin_name', 'date_of_birth', 'gender']);
const VALIDATION_FIELDS = ['external_ref', 'khmer_name', 'latin_name', 'date_of_birth', 'gender', 'name'];

export interface IdentityListQuery {
  page: number;
  limit: number;
  offset: number;
  q: string | null;
  status: IdentityStatus | null;
}

export interface IdentitySearchQuery extends IdentityListQuery {
  q: string;
  script: SearchScript | null;
  minScore: number;
  mode: SearchMode;
}

export interface IdentityFields {
  khmer_name?: string;
  latin_name?: string;
  date_of_birth?: string;
  gender?: string;
}

export interface RedactableIdentity {
  date_of_birth: string | null;
  gender: string | null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function validationError(message: string, field: string): BadRequestException {
  return new BadRequestException({
    message,
    details: [{ field, message }],
  });
}

export function parseIntegerParam(
  raw: unknown,
  field: string,
  fallback: number,
  min: number,
  max: number,
): number {
  if (raw === undefined || raw === '') return fallback;
  if (typeof raw !== 'string' || !/^\d+$/.test(raw.trim())) {
    throw validationError(`${field} must be an integer between ${min} and ${max}.`, field);
  }
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed < min || parsed > max) {
    throw validationError(`${field} must be an integer between ${min} and ${max}.`, field);
  }
  return parsed;
}

/**
 * Normalize a free-text search term the same way identity names are stored:
 * NFC, trimmed, whitespace collapsed and case-folded. Khmer marks are preserved.
 */
export function normalizeSearchTerm(raw: unknown): string | null {
  if (raw === undefined) return null;
  if (typeof raw !== 'string') {
    throw validationError('q must be a single string value.', 'q');
  }
  const normalized = raw.normalize('NFC').trim().replace(/\s+/gu, ' ');
  if (!normalized) return null;
  if (CONTROL_CHARS_RE.test(normalized)) {
    throw validationError('q must not contain control characters.', 'q');
  }
  if (Array.from(normalized).length > MAX_SEARCH_LENGTH) {
    throw validationError(`q must be at most ${MAX_SEARCH_LENGTH} characters.`, 'q');
  }
  return normalized.toLowerCase();
}

/**
 * Parse and bound list/search query parameters. Unknown parameters, invalid
 * numbers and invalid statuses are rejected before a database query runs.
 */
export function parseListQuery(
  raw: Record<string, unknown>,
  options: { defaultLimit?: number; canSeeArchived?: boolean } = {},
): IdentityListQuery {
  const unknown = Object.keys(raw).filter(
    (key) => !LIST_QUERY_FIELDS.has(key) && raw[key] !== undefined,
  );
  if (unknown.length > 0) {
    throw new BadRequestException({
      message: 'Unexpected query parameter(s).',
      details: unknown.map((field) => ({ field, message: 'Query parameter is not allowed.' })),
    });
  }

  const page = parseIntegerParam(raw.page, 'page', 1, 1, 1_000_000);
  const limit = parseIntegerParam(
    raw.limit,
    'limit',
    options.defaultLimit ?? DEFAULT_PAGE_SIZE,
    1,
    MAX_PAGE_SIZE,
  );

  let status: IdentityStatus | null = null;
  if (raw.status !== undefined && raw.status !== '') {
    if (typeof raw.status !== 'string') {
      throw validationError('status must be a single value.', 'status');
    }
    const candidate = raw.status.trim().toLowerCase();
    if (!IDENTITY_STATUSES.includes(candidate as IdentityStatus)) {
      throw validationError(
        `status must be one of: ${IDENTITY_STATUSES.join(', ')}.`,
        'status',
      );
    }
    if (candidate === 'inactive' && !options.canSeeArchived) {
      throw new ForbiddenException('Archived records require administrator access.');
    }
    status = candidate as IdentityStatus;
  }

  return {
    page,
    limit,
    offset: (page - 1) * limit,
    q: normalizeSearchTerm(raw.q),
    status,
  };
}

/**
 * Parse intelligent-search parameters. `q` is required; `script` narrows the
 * candidate names, `minScore` drops weak matches and `mode=exact` skips NLP.
 */
export function parseSearchQuery(
  raw: Record<string, unknown>,
  options: { defaultLimit?: number; canSeeArchived?: boolean } = {},
): IdentitySearchQuery {
  const unknown = Object.keys(raw).filter(
    (key) => !SEARCH_QUERY_FIELDS.has(key) && raw[key] !== undefined,
  );
  if (unknown.length > 0) {
    throw new BadRequestException({
      message: 'Unexpected query parameter(s).',
      details: unknown.map((field) => ({ field, message: 'Query parameter is not allowed.' })),
    });
  }

  const base = parseListQuery(
    { page: raw.page, limit: raw.limit, q: raw.q, status: raw.status },
    options,
  );
  if (!base.q) {
    throw validationError('q is required for search.', 'q');
  }

  let script: SearchScript | null = null;
  if (raw.script !== undefined && raw.script !== '') {
    if (typeof raw.script !== 'string') {
      throw validationError('script must be a single value.', 'script');
    }
    const candidate = raw.script.trim().toLowerCase();
    if (!SEARCH_SCRIPTS.includes(candidate as SearchScript)) {
      throw validationError(`script must be one of: ${SEARCH_SCRIPTS.join(', ')}.`, 'script');
    }
    script = candidate as SearchScript;
  }

  const minScore = parseIntegerParam(raw.minScore, 'minScore', 0, 0, 100);

  let mode: SearchMode = 'intelligent';
  if (raw.mode !== undefined && raw.mode !== '') {
    if (typeof raw.mode !== 'string') {
      throw validationError('mode must be a single value.', 'mode');
    }
    const candidate = raw.mode.trim().toLowerCase();
    if (candidate !== 'intelligent' && candidate !== 'exact') {
      throw validationError('mode must be intelligent or exact.', 'mode');
    }
    mode = candidate;
  }

  return { ...base, q: base.q, script, minScore, mode };
}

/** A path identifier is either a UUID or a schema-valid external reference. */
export function parseRecordIdentifier(raw: unknown): string {
  if (typeof raw !== 'string') {
    throw validationError('Record identifier is required.', 'id');
  }
  const value = raw.trim();
  if (!value || (!UUID_RE.test(value) && !EXTERNAL_REF_RE.test(value))) {
    throw validationError(
      'Record identifier must be a UUID or a 1-64 character external reference.',
      'id',
    );
  }
  return value;
}

/**
 * Read an identity create/update body. Unknown fields and non-string values are
 * rejected. A Khmer primary name is required and can never be cleared.
 */
export function readIdentityBody(body: unknown, options: { partial: boolean }): IdentityFields {
  if (!isRecord(body)) {
    throw new BadRequestException({
      message: 'Request body must be a JSON object.',
      details: [],
    });
  }

  const unknown = Object.keys(body).filter((key) => !IDENTITY_BODY_FIELDS.has(key));
  if (unknown.length > 0) {
    throw new BadRequestException({
      message: 'Unexpected field(s) in request body.',
      details: unknown.map((field) => ({ field, message: 'Field is not allowed.' })),
    });
  }

  const fields: IdentityFields = {};
  for (const [key, value] of Object.entries(body)) {
    if (typeof value !== 'string') {
      throw validationError(`${key} must be a string.`, key);
    }
    fields[key as keyof IdentityFields] = value;
  }

  if (options.partial && Object.keys(fields).length === 0) {
    throw new BadRequestException({
      message: 'Provide at least one identity field to update.',
      details: [],
    });
  }
  if (!options.partial && fields.khmer_name === undefined) {
    throw validationError('Khmer full name is required.', 'khmer_name');
  }
  if (fields.khmer_name !== undefined && !fields.khmer_name.trim()) {
    throw validationError('Khmer full name is required.', 'khmer_name');
  }

  return fields;
}

/**
 * Validate a complete set of identity values with the same rules as CSV
 * import. Returns the normalized name forms written to PostgreSQL.
 */
export function validateIdentityValues(
  fields: IdentityFields,
  externalRef: string,
): ValidatedIdentityCsvRow {
  const values: Record<string, string> = { external_ref: externalRef };
  for (const [key, value] of Object.entries(fields)) {
    if (value !== undefined) values[key] = value;
  }

  const result = validateCsvIdentityRow(values);
  if (!result.ok) {
    const field = VALIDATION_FIELDS.find((name) => result.reason.startsWith(name)) ?? 'identity';
    throw validationError(result.reason, field);
  }
  return result.data;
}

/**
 * Apply the agreed read policy: Viewers see the birth year and no gender;
 * Reviewers, Admins and Superadmins see the permitted full record.
 */
export function redactIdentityForRole<T extends RedactableIdentity>(row: T, role: BackendRole): T {
  if (role !== 'VIEWER') return row;
  return {
    ...row,
    date_of_birth: row.date_of_birth ? row.date_of_birth.slice(0, 4) : null,
    gender: null,
  } as T;
}

export function canSeeArchived(role: BackendRole): boolean {
  return role === 'ADMIN' || role === 'SUPERADMIN';
}
