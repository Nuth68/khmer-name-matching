import {
  BadGatewayException,
  BadRequestException,
  GatewayTimeoutException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { NlpService } from './nlp.service.js';

const NLP_URL = 'http://nlp.test';

const RAW_RESULT = {
  score: 94,
  explanation: 'Fictional comparison evidence.',
  distance: 1,
  maxLength: 8,
  method: 'hybrid-xgboost',
  matchedVariant: 'Sokh',
  variantType: 'spelling-candidate',
  dictionaryEntry: null,
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('NlpService', () => {
  let service: NlpService;
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    vi.stubEnv('NLP_BASE_URL', NLP_URL);
    vi.stubEnv('NLP_TIMEOUT_MS', '1000');
    service = new NlpService();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it('returns a validated upstream result', async () => {
    fetchMock.mockResolvedValue(jsonResponse(RAW_RESULT));

    await expect(service.compare('សុខ ដារ៉ា', 'Sokh Dara')).resolves.toEqual(RAW_RESULT);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      'http://nlp.test/api/compare',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ firstName: 'សុខ ដារ៉ា', secondName: 'Sokh Dara' }),
      }),
    );
  });

  it('retries once after a transient upstream 503', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ error: 'busy' }, 503))
      .mockResolvedValueOnce(jsonResponse(RAW_RESULT));

    await expect(service.compare('A', 'B')).resolves.toEqual(RAW_RESULT);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('does not retry invalid upstream input', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ detail: 'firstName is required' }, 422));

    await expect(service.compare('A', 'B')).rejects.toBeInstanceOf(BadRequestException);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('retries once after a connection failure', async () => {
    fetchMock
      .mockRejectedValueOnce(new TypeError('fetch failed'))
      .mockResolvedValueOnce(jsonResponse(RAW_RESULT));

    await expect(service.compare('A', 'B')).resolves.toEqual(RAW_RESULT);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('maps repeated timeouts to 504 after one retry', async () => {
    fetchMock.mockRejectedValue(new DOMException('timed out', 'TimeoutError'));

    await expect(service.compare('A', 'B')).rejects.toBeInstanceOf(GatewayTimeoutException);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('maps repeated connection failures to 503 after one retry', async () => {
    fetchMock.mockRejectedValue(new TypeError('fetch failed'));

    await expect(service.compare('A', 'B')).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('maps invalid JSON and malformed payloads to 502 without retrying', async () => {
    fetchMock.mockResolvedValueOnce(new Response('not json', { status: 200 }));
    await expect(service.compare('A', 'B')).rejects.toBeInstanceOf(BadGatewayException);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    fetchMock.mockClear();
    fetchMock.mockResolvedValueOnce(jsonResponse({ score: 'high' }));
    await expect(service.compare('A', 'B')).rejects.toBeInstanceOf(BadGatewayException);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('checks a bounded batch of duplicate candidates', async () => {
    const upstream = {
      name: 'សុខ ដារ៉ា',
      results: [
        {
          candidate: 'Sok Dara',
          spelling: 100,
          variant: 89,
          phonetic: 100,
          score: 96,
          matchedBy: 'spelling',
          decision: 'likely_match',
        },
      ],
      bestMatch: 'Sok Dara',
    };
    fetchMock.mockResolvedValue(jsonResponse(upstream));

    await expect(
      service.checkDuplicates('សុខ ដារ៉ា', ['Sok Dara', 'Sokh Dara']),
    ).resolves.toEqual(upstream);
    expect(fetchMock).toHaveBeenCalledWith(
      'http://nlp.test/api/duplicates/check',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ name: 'សុខ ដារ៉ា', candidates: ['Sok Dara', 'Sokh Dara'] }),
      }),
    );
  });

  it('rejects a malformed duplicate-check payload', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({
        name: 'A',
        results: [{ candidate: 'B', spelling: 'high' }],
        bestMatch: 'B',
      }),
    );

    await expect(service.checkDuplicates('A', ['B'])).rejects.toBeInstanceOf(
      BadGatewayException,
    );
  });

  it('reports health without retrying', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ status: 'ok' }));
    await expect(service.health()).resolves.toBeUndefined();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    fetchMock.mockClear();
    fetchMock.mockResolvedValueOnce(jsonResponse({ status: 'error' }, 503));
    await expect(service.health()).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
