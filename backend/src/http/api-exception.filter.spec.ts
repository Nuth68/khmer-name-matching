import {
  ArgumentsHost,
  BadRequestException,
  GatewayTimeoutException,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { Response } from 'express';
import { ApiExceptionFilter } from './api-exception.filter.js';

function fakeHost(): { host: ArgumentsHost; status: ReturnType<typeof vi.fn>; json: ReturnType<typeof vi.fn> } {
  const json = vi.fn();
  const status = vi.fn(() => ({ json }));
  const host = {
    switchToHttp: () => ({ getResponse: () => ({ status }) as unknown as Response }),
  } as unknown as ArgumentsHost;

  return { host, status, json };
}

describe('ApiExceptionFilter', () => {
  const filter = new ApiExceptionFilter();

  beforeEach(() => {
    vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('returns validation details in the approved envelope', () => {
    const { host, status, json } = fakeHost();
    const details = [{ field: 'firstName', message: 'Name must not be empty.' }];

    filter.catch(
      new BadRequestException({ message: 'Invalid comparison input.', details }),
      host,
    );

    expect(status).toHaveBeenCalledWith(400);
    expect(json).toHaveBeenCalledWith({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid comparison input.',
        details,
      },
    });
  });

  it('maps not found and upstream failures to stable codes', () => {
    const notFound = fakeHost();
    filter.catch(new NotFoundException('Missing'), notFound.host);
    expect(notFound.json).toHaveBeenCalledWith({
      success: false,
      error: { code: 'NOT_FOUND', message: 'Missing', details: [] },
    });

    const unavailable = fakeHost();
    filter.catch(new ServiceUnavailableException('NLP unavailable'), unavailable.host);
    expect(unavailable.status).toHaveBeenCalledWith(503);
    expect(unavailable.json.mock.calls[0]?.[0]).toMatchObject({
      error: { code: 'NLP_UNAVAILABLE', message: 'NLP unavailable' },
    });

    const timeout = fakeHost();
    filter.catch(new GatewayTimeoutException('NLP timeout'), timeout.host);
    expect(timeout.status).toHaveBeenCalledWith(504);
    expect(timeout.json.mock.calls[0]?.[0]).toMatchObject({
      error: { code: 'NLP_TIMEOUT', message: 'NLP timeout' },
    });
  });

  it('maps body-parser style 413 errors without leaking internals', () => {
    const { host, status, json } = fakeHost();

    filter.catch(Object.assign(new Error('request entity too large'), { status: 413 }), host);

    expect(status).toHaveBeenCalledWith(413);
    expect(json).toHaveBeenCalledWith({
      success: false,
      error: {
        code: 'PAYLOAD_TOO_LARGE',
        message: 'Request body is too large.',
        details: [],
      },
    });
  });

  it('hides unexpected error details behind INTERNAL_ERROR', () => {
    const { host, status, json } = fakeHost();

    filter.catch(new Error('database password leaked'), host);

    expect(status).toHaveBeenCalledWith(500);
    expect(json).toHaveBeenCalledWith({
      success: false,
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Internal server error',
        details: [],
      },
    });
  });
});
