import {
  DEFAULT_NLP_BASE_URL,
  DEFAULT_NLP_TIMEOUT_MS,
  readNlpConfig,
} from './nlp.config.js';

describe('readNlpConfig', () => {
  it('uses the local FastAPI defaults', () => {
    expect(readNlpConfig({})).toEqual({
      baseUrl: DEFAULT_NLP_BASE_URL,
      timeoutMs: DEFAULT_NLP_TIMEOUT_MS,
    });
  });

  it('reads the Compose service URL and strips trailing slashes', () => {
    expect(readNlpConfig({ NLP_BASE_URL: 'http://nlp:8000/' })).toEqual({
      baseUrl: 'http://nlp:8000',
      timeoutMs: DEFAULT_NLP_TIMEOUT_MS,
    });
  });

  it('rejects a relative or unsupported URL', () => {
    expect(() => readNlpConfig({ NLP_BASE_URL: 'nlp:8000' })).toThrow(/NLP_BASE_URL/);
    expect(() => readNlpConfig({ NLP_BASE_URL: 'ftp://nlp:8000' })).toThrow(/NLP_BASE_URL/);
  });

  it('rejects a non-positive timeout', () => {
    expect(() => readNlpConfig({ NLP_TIMEOUT_MS: '0' })).toThrow(/NLP_TIMEOUT_MS/);
    expect(() => readNlpConfig({ NLP_TIMEOUT_MS: 'soon' })).toThrow(/NLP_TIMEOUT_MS/);
  });
});
