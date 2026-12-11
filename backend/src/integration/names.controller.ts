import {
  BadRequestException,
  Body,
  Controller,
  HttpCode,
  PayloadTooLargeException,
  Post,
} from '@nestjs/common';
import { ApiBadGatewayResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { NlpService } from '../nlp/nlp.service.js';

export const MAX_NAME_LENGTH = 150;
const ALLOWED_FIELDS = new Set(['firstName', 'secondName']);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readName(body: Record<string, unknown>, field: 'firstName' | 'secondName'): string {
  const value = body[field];

  if (typeof value !== 'string') {
    throw new BadRequestException(`${field} must be a string.`);
  }

  const trimmed = value.trim();

  if (!trimmed) {
    throw new BadRequestException(`${field} must not be empty.`);
  }

  if (Array.from(trimmed).length > MAX_NAME_LENGTH) {
    throw new PayloadTooLargeException(
      `Each name must be at most ${MAX_NAME_LENGTH} characters.`,
    );
  }

  return value;
}

/**
 * Public name-comparison endpoint.
 *
 * React calls this route; NestJS validates the request and forwards it to the
 * internal FastAPI service. A standalone comparison does not touch PostgreSQL.
 */
@ApiTags('Names')
@Controller('api/v1/names')
export class NamesController {
  constructor(private readonly nlp: NlpService) {}

  @Post('compare')
  @HttpCode(200)
  @ApiOperation({ summary: 'Compare two names through the internal NLP service' })
  @ApiOkResponse({ description: 'Name similarity evidence returned by FastAPI.' })
  @ApiBadGatewayResponse({ description: 'The internal NLP service failed or was unavailable.' })
  async compare(@Body() body: unknown) {
    if (!isRecord(body)) {
      throw new BadRequestException('Request body must be a JSON object.');
    }

    const unexpected = Object.keys(body).find((key) => !ALLOWED_FIELDS.has(key));

    if (unexpected) {
      throw new BadRequestException(`Unexpected field: ${unexpected}`);
    }

    const firstName = readName(body, 'firstName');
    const secondName = readName(body, 'secondName');

    return this.nlp.compare(firstName, secondName);
  }
}
