import type { NlpCompareResult, NlpMethod } from '../nlp/nlp.service.js';

export type ComparisonType =
  | 'khmer_khmer'
  | 'latin_latin'
  | 'khmer_latin'
  | 'mixed'
  | 'unknown';

export type ConfidenceLevel = 'low' | 'medium' | 'high' | null;

export interface PublicCompareDetails {
  normalizedFirstName: string | null;
  normalizedSecondName: string | null;
  matchedVariant: string | null;
  variantType: string | null;
  distance: number | null;
  maxLength: number | null;
}

/**
 * Public comparison shape from `docs/api/openapi-v1.yaml` (`CompareResult`).
 *
 * Only evidence the NLP service actually produced is mapped. Normalized names
 * and confidence bands stay `null` until the NLP contract exposes them and
 * numeric thresholds are approved, so the API never invents evidence.
 */
export interface PublicCompareResult {
  score: number | null;
  confidenceLevel: ConfidenceLevel;
  comparisonType: ComparisonType;
  method: NlpMethod;
  explanation: string;
  details: PublicCompareDetails;
  thresholdVersion: string | null;
}

const KHMER_PATTERN = /[\u1780-\u17ff]/u;
const LATIN_PATTERN = /\p{Script=Latin}/u;

type ScriptKind = 'khmer' | 'latin' | 'mixed' | 'unknown';

function scriptKind(value: string): ScriptKind {
  const hasKhmer = KHMER_PATTERN.test(value);
  const hasLatin = LATIN_PATTERN.test(value);

  if (hasKhmer && hasLatin) {
    return 'mixed';
  }

  if (hasKhmer) {
    return 'khmer';
  }

  if (hasLatin) {
    return 'latin';
  }

  return 'unknown';
}

export function comparisonTypeFor(firstName: string, secondName: string): ComparisonType {
  const first = scriptKind(firstName);
  const second = scriptKind(secondName);

  if (first === 'unknown' || second === 'unknown') {
    return 'unknown';
  }

  if (first === 'mixed' || second === 'mixed') {
    return 'mixed';
  }

  if (first === 'khmer' && second === 'khmer') {
    return 'khmer_khmer';
  }

  if (first === 'latin' && second === 'latin') {
    return 'latin_latin';
  }

  return 'khmer_latin';
}

export const THRESHOLD_VERSION = 'v1-50-80';
export const REVIEW_THRESHOLD = 50;
export const LIKELY_MATCH_THRESHOLD = 80;

export function confidenceLevelForScore(score: number | null): ConfidenceLevel {
  if (score === null) {
    return null;
  }
  if (score < REVIEW_THRESHOLD) {
    return 'low';
  }
  if (score < LIKELY_MATCH_THRESHOLD) {
    return 'medium';
  }
  return 'high';
}

/**
 * Transform raw FastAPI evidence into the approved NestJS response body.
 *
 * Applies the approved 3-band threshold policy (`v1-50-80`):
 * - `< 50`: `low` (no match)
 * - `50–79`: `medium` (review)
 * - `>= 80`: `high` (likely match)
 */
export function toPublicCompareResult(
  result: NlpCompareResult,
  firstName: string,
  secondName: string,
): PublicCompareResult {
  const confidenceLevel = confidenceLevelForScore(result.score);
  return {
    score: result.score,
    confidenceLevel,
    comparisonType: comparisonTypeFor(firstName, secondName),
    method: result.method,
    explanation: result.explanation,
    details: {
      normalizedFirstName: null,
      normalizedSecondName: null,
      matchedVariant: result.matchedVariant,
      variantType: result.variantType,
      distance: result.distance,
      maxLength: result.maxLength,
    },
    thresholdVersion: confidenceLevel === null ? null : THRESHOLD_VERSION,
  };
}
