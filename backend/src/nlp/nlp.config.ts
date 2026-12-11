/**
 * Configuration for the internal Khmer NLP (FastAPI) service.
 *
 * The React application never calls FastAPI directly: NestJS is the only
 * public API and forwards name comparisons over the internal network.
 */

export const DEFAULT_NLP_BASE_URL = 'http://127.0.0.1:8000';
export const DEFAULT_NLP_TIMEOUT_MS = 10_000;

export interface NlpConfig {
  baseUrl: string;
  timeoutMs: number;
}

function optional(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

/**
 * Read the internal NLP connection settings from the environment.
 *
 * `NLP_BASE_URL` must be an absolute http(s) URL. `NLP_TIMEOUT_MS` must be a
 * positive integer so a hung upstream cannot stall a request indefinitely.
 */
export function readNlpConfig(env: NodeJS.ProcessEnv = process.env): NlpConfig {
  const rawBaseUrl = optional(env.NLP_BASE_URL) ?? DEFAULT_NLP_BASE_URL;
  const baseUrl = rawBaseUrl.replace(/\/+$/, '');

  let parsed: URL;

  try {
    parsed = new URL(baseUrl);
  } catch {
    throw new Error(`NLP_BASE_URL must be an absolute URL, received "${rawBaseUrl}".`);
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(`NLP_BASE_URL must use http or https, received "${rawBaseUrl}".`);
  }

  const rawTimeout = optional(env.NLP_TIMEOUT_MS) ?? String(DEFAULT_NLP_TIMEOUT_MS);
  const timeoutMs = Number(rawTimeout);

  if (!Number.isInteger(timeoutMs) || timeoutMs < 1) {
    throw new Error(`NLP_TIMEOUT_MS must be a positive integer, received "${rawTimeout}".`);
  }

  return { baseUrl, timeoutMs };
}
