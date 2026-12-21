import {
  BadGatewayException,
  GatewayTimeoutException,
  INestApplication,
  ServiceUnavailableException,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { ApiExceptionFilter } from '../src/http/api-exception.filter.js';
import { NamesController } from '../src/integration/names.controller.js';
import { NlpService } from '../src/nlp/nlp.service.js';

const RAW_RESULT = {
  score: 100,
  explanation: 'The Khmer name matches a known romanisation variant.',
  distance: 0,
  maxLength: 8,
  method: 'dictionary-assisted',
  matchedVariant: 'Sok Dara',
  variantType: 'spelling-candidate',
  dictionaryEntry: null,
};

describe('POST /api/v1/names/compare (e2e contract)', () => {
  let app: INestApplication<App>;
  const compare = vi.fn();

  beforeEach(async () => {
    compare.mockReset();
    const module: TestingModule = await Test.createTestingModule({
      controllers: [NamesController],
      providers: [{ provide: NlpService, useValue: { compare } }],
    }).compile();

    app = module.createNestApplication();
    app.useGlobalFilters(new ApiExceptionFilter());
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('returns the approved success envelope', async () => {
    compare.mockResolvedValue(RAW_RESULT);

    const response = await request(app.getHttpServer())
      .post('/api/v1/names/compare')
      .send({ firstName: 'សុខ ដារ៉ា', secondName: 'Sokh Dara' })
      .expect(200);

    expect(response.body).toEqual({
      success: true,
      data: {
        score: 100,
        confidenceLevel: 'high',
        comparisonType: 'khmer_latin',
        method: 'dictionary-assisted',
        explanation: 'The Khmer name matches a known romanisation variant.',
        details: {
          normalizedFirstName: null,
          normalizedSecondName: null,
          matchedVariant: 'Sok Dara',
          variantType: 'spelling-candidate',
          distance: 0,
          maxLength: 8,
        },
        thresholdVersion: 'v1-50-80',
      },
    });
    expect(compare).toHaveBeenCalledWith('សុខ ដារ៉ា', 'Sokh Dara');
  });

  it('rejects invalid input with field details', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/names/compare')
      .send({ firstName: '', secondName: 12345, extra: true })
      .expect(400);

    expect(response.body).toMatchObject({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid comparison input.',
      },
    });
    expect(response.body.error.details).toEqual(
      expect.arrayContaining([
        { field: 'extra', message: 'Field is not allowed.' },
        { field: 'firstName', message: 'Name must not be empty.' },
        { field: 'secondName', message: 'Name must be a string.' },
      ]),
    );
    expect(compare).not.toHaveBeenCalled();
  });

  it('maps NLP bad responses, unavailability and timeouts', async () => {
    compare.mockRejectedValueOnce(new BadGatewayException('Malformed upstream'));
    let response = await request(app.getHttpServer())
      .post('/api/v1/names/compare')
      .send({ firstName: 'A', secondName: 'B' })
      .expect(502);
    expect(response.body).toEqual({
      success: false,
      error: { code: 'NLP_BAD_RESPONSE', message: 'Malformed upstream', details: [] },
    });

    compare.mockRejectedValueOnce(new ServiceUnavailableException('NLP unavailable'));
    response = await request(app.getHttpServer())
      .post('/api/v1/names/compare')
      .send({ firstName: 'A', secondName: 'B' })
      .expect(503);
    expect(response.body).toEqual({
      success: false,
      error: { code: 'NLP_UNAVAILABLE', message: 'NLP unavailable', details: [] },
    });

    compare.mockRejectedValueOnce(new GatewayTimeoutException('NLP timeout'));
    response = await request(app.getHttpServer())
      .post('/api/v1/names/compare')
      .send({ firstName: 'A', secondName: 'B' })
      .expect(504);
    expect(response.body).toEqual({
      success: false,
      error: { code: 'NLP_TIMEOUT', message: 'NLP timeout', details: [] },
    });
  });
});
