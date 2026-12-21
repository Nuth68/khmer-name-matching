import {
  BadGatewayException,
  BadRequestException,
  GatewayTimeoutException,
  Injectable,
  PayloadTooLargeException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { readNlpConfig } from './nlp.config.js';
import type { NlpConfig } from './nlp.config.js';

export type NlpMethod = 'levenshtein' | 'dictionary-assisted' | 'hybrid-xgboost' | 'unavailable';

export interface NlpRomanisationVariant {
  latin: string;
  kind: string;
  note: string;
}

export interface NlpDictionaryEntry {
  khmer: string;
  variants: NlpRomanisationVariant[];
}

export interface NlpCompareResult {
  score: number | null;
  explanation: string;
  distance: number | null;
  maxLength: number | null;
  method: NlpMethod;
  matchedVariant: string | null;
  variantType: string | null;
  dictionaryEntry: NlpDictionaryEntry | null;
}

export interface NlpColumnDetection {
  index: number;
  field: string;
  confidence: 'high' | 'review' | 'low';
  automatic: boolean;
  nonNameEvidence: boolean;
  script: 'khmer' | 'latin' | 'mixed' | 'unknown';
  explanation: string;
  predictions: Array<{
    field: string;
    score: number;
    headerCosine: number | null;
    sampleCosine: number | null;
  }>;
}

export interface NlpRomanizeResult {
  romanizedNames: string[];
  method: 'dictionary' | 'rule-based';
  note: string;
}

export interface NlpDuplicateCandidate {
  candidateName: string;
  comparison: NlpCompareResult;
}

export interface NlpDuplicateCheckResult {
  name: string;
  results: NlpDuplicateCandidate[];
  decision: string;
  note: string;
}

const NLP_METHODS: ReadonlySet<string> = new Set([
  'levenshtein',
  'dictionary-assisted',
  'hybrid-xgboost',
  'unavailable',
]);

/** One transient retry after the first attempt, per the approved contract. */
const MAX_ATTEMPTS = 2;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isNullableInteger(value: unknown, minimum: number): boolean {
  return value === null || (typeof value === 'number' && Number.isInteger(value) && value >= minimum);
}

function isNullableString(value: unknown): boolean {
  return value === null || typeof value === 'string';
}

function isCompareResult(value: unknown): value is NlpCompareResult {
  return (
    isRecord(value) &&
    (value.score === null ||
      (typeof value.score === 'number' &&
        Number.isInteger(value.score) &&
        value.score >= 0 &&
        value.score <= 100)) &&
    typeof value.explanation === 'string' &&
    isNullableInteger(value.distance, 0) &&
    isNullableInteger(value.maxLength, 0) &&
    typeof value.method === 'string' &&
    NLP_METHODS.has(value.method) &&
    isNullableString(value.matchedVariant) &&
    isNullableString(value.variantType) &&
    (value.dictionaryEntry === null || isRecord(value.dictionaryEntry))
  );
}

function isRomanizeResult(value: unknown): value is NlpRomanizeResult {
  return (
    isRecord(value) &&
    Array.isArray(value.romanizedNames) &&
    value.romanizedNames.every((item) => typeof item === 'string') &&
    (value.method === 'dictionary' || value.method === 'rule-based') &&
    typeof value.note === 'string'
  );
}

function isDuplicateCheckResult(value: unknown): value is NlpDuplicateCheckResult {
  return (
    isRecord(value) &&
    typeof value.name === 'string' &&
    Array.isArray(value.results) &&
    value.results.every(
      (item) =>
        isRecord(item) &&
        typeof item.candidateName === 'string' &&
        isCompareResult(item.comparison),
    ) &&
    typeof value.decision === 'string' &&
    typeof value.note === 'string'
  );
}

function upstreamMessage(body: unknown): string | undefined {
  if (!isRecord(body)) {
    return undefined;
  }

  if (typeof body.error === 'string' && body.error.trim()) {
    return body.error;
  }

  if (typeof body.detail === 'string' && body.detail.trim()) {
    return body.detail;
  }

  return undefined;
}

/**
 * Client for the internal FastAPI name-similarity service.
 *
 * The service validates the upstream response shape instead of trusting it, and
 * maps transport failures to contract errors so the public API never invents a
 * score when NLP is unavailable. One retry is allowed for transient failures
 * (timeout, connection failure, upstream 5xx); validation errors are not retried.
 */
@Injectable()
export class NlpService {
  private readonly config: NlpConfig;

  constructor() {
    this.config = readNlpConfig();
  }

  async compare(firstName: string, secondName: string): Promise<NlpCompareResult> {
    const body = await this.postJson('/api/compare', { firstName, secondName });

    if (!isCompareResult(body)) {
      throw new BadGatewayException('The NLP service response has an unexpected format.');
    }

    return body;
  }

  /**
   * Compare one name against a bounded batch of candidate names (max 50 in the
   * upstream contract). Used by intelligent search to rank records without
   * issuing one HTTP request per record.
   */
  async checkDuplicates(name: string, candidates: string[]): Promise<NlpDuplicateCheckResult> {
    const body = await this.postJson('/api/duplicates/check', { name, candidates });

    if (!isDuplicateCheckResult(body)) {
      throw new BadGatewayException('The NLP service response has an unexpected format.');
    }

    return body;
  }

  private async postJson(path: string, payload: unknown): Promise<unknown> {
    const response = await this.requestWithRetry(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    let body: unknown;

    try {
      body = await response.json();
    } catch {
      throw new BadGatewayException('The NLP service returned an invalid response.');
    }

    if (!response.ok) {
      const message = upstreamMessage(body) ?? `The NLP service failed (${response.status}).`;

      if (response.status === 413) {
        throw new PayloadTooLargeException(message);
      }

      if (response.status === 503) {
        throw new ServiceUnavailableException(message);
      }

      if (response.status === 504) {
        throw new GatewayTimeoutException(message);
      }

      if (response.status >= 400 && response.status < 500) {
        throw new BadRequestException(message);
      }

      throw new BadGatewayException(message);
    }

    return body;
  }

  async romanize(khmerName: string): Promise<NlpRomanizeResult> {
    const body = await this.postJson('/api/romanize', { khmerName });

    if (!isRomanizeResult(body)) {
      throw new BadGatewayException('The NLP service response has an unexpected format.');
    }

    return body;
  }

  async health(): Promise<void> {
    const response = await this.requestWithRetry(
      '/api/health',
      { method: 'GET' },
      { retry: false },
    );

    if (!response.ok) {
      throw new ServiceUnavailableException('The NLP service health check failed.');
    }
  }

  async detectImportColumns(columns: Array<{ index: number; header: string; samples: string[] }>) {
    const response = await this.request('/api/import/columns', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ columns }),
    }, 90_000);
    if (!response.ok) throw new ServiceUnavailableException('Local column detection is unavailable.');
    const body: unknown = await response.json();
    if (!isRecord(body) || body.model !== 'BAAI/bge-m3' || !Array.isArray(body.columns)
      || body.columns.length !== columns.length) {
      throw new BadGatewayException('Invalid column detection response.');
    }
    const predictions = new Map<number, NlpColumnDetection>();
    for (const result of body.columns) {
      if (!isRecord(result) || typeof result.index !== 'number' || !columns[result.index]
        || predictions.has(result.index) || typeof result.field !== 'string'
        || !['high', 'review', 'low'].includes(String(result.confidence))
        || typeof result.automatic !== 'boolean' || typeof result.nonNameEvidence !== 'boolean'
        || typeof result.explanation !== 'string'
        || !['khmer', 'latin', 'mixed', 'unknown'].includes(String(result.script))
        || !Array.isArray(result.predictions) || !result.predictions.every((p) => isRecord(p)
          && typeof p.field === 'string' && typeof p.score === 'number' && Number.isFinite(p.score)
          && (p.headerCosine === null || typeof p.headerCosine === 'number' && Number.isFinite(p.headerCosine))
          && (p.sampleCosine === null || typeof p.sampleCosine === 'number' && Number.isFinite(p.sampleCosine)))) {
        throw new BadGatewayException('Invalid column detection response.');
      }
      predictions.set(result.index, result as unknown as NlpColumnDetection);
    }
    return { model: body.model, predictions };
  }

  private async requestWithRetry(
    path: string,
    init: RequestInit,
    options: { retry?: boolean } = {},
  ): Promise<Response> {
    const attempts = options.retry === false ? 1 : MAX_ATTEMPTS;

    for (let attempt = 1; attempt <= attempts; attempt += 1) {
      try {
        const response = await this.request(path, init);

        if (attempt < attempts && response.status >= 500) {
          await response.body?.cancel().catch(() => undefined);
          continue;
        }

        return response;
      } catch (error) {
        const transient =
          error instanceof GatewayTimeoutException ||
          error instanceof ServiceUnavailableException;

        if (!transient || attempt >= attempts) {
          throw error;
        }
      }
    }

    // The loop always returns or throws; this satisfies exhaustiveness checks.
    throw new ServiceUnavailableException('The NLP service is unavailable.');
  }

  private async request(path: string, init: RequestInit, timeoutMs = this.config.timeoutMs): Promise<Response> {
    try {
      return await fetch(`${this.config.baseUrl}${path}`, {
        ...init,
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (error) {
      if (error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError')) {
        throw new GatewayTimeoutException('The NLP service did not respond in time.');
      }

      throw new ServiceUnavailableException('The NLP service is unavailable.');
    }
  }
}
