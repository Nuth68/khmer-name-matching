import { BadRequestException, Body, Controller, HttpCode, Post } from '@nestjs/common';
import { ApiBadGatewayResponse, ApiBody, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { NlpService } from '../nlp/nlp.service.js';
import { toPublicCompareResult } from './compare-result.js';

export const MAX_NAME_LENGTH = 150;
const MAX_DUPLICATE_CANDIDATES = 50;
const ALLOWED_FIELDS = new Set(['firstName', 'secondName']);
const CONTROL_CHARACTERS = /\p{Cc}/u;
const MARKUP = /[<>]/u;
const LETTER = /\p{L}/u;
const SUPPORTED_SCRIPT = /\p{Script=Khmer}|\p{Script=Latin}/u;

interface FieldIssue {
  field: string;
  message: string;
}

type NameResult = { value: string } | { error: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function invalidInput(details: FieldIssue[]): BadRequestException {
  return new BadRequestException({
    message: 'Invalid comparison input.',
    details,
  });
}

function invalidDuplicateInput(details: FieldIssue[]): BadRequestException {
  return new BadRequestException({
    message: 'Invalid duplicate-check input.',
    details,
  });
}

/**
 * Validate one name using the approved input rules:
 * trimmed 1-150 Unicode code points, Khmer or Latin, at least one letter, no
 * markup or control characters.
 */
function validateName(value: unknown): NameResult {
  if (typeof value !== 'string') {
    return { error: 'Name must be a string.' };
  }

  const trimmed = value.normalize('NFC').trim();

  if (!trimmed) {
    return { error: 'Name must not be empty.' };
  }

  if (CONTROL_CHARACTERS.test(trimmed)) {
    return { error: 'Name must not contain control characters.' };
  }

  const normalized = trimmed.replace(/\s+/gu, ' ');

  if (Array.from(normalized).length > MAX_NAME_LENGTH) {
    return { error: `Name must be at most ${MAX_NAME_LENGTH} characters.` };
  }

  if (MARKUP.test(normalized)) {
    return { error: 'Name must not contain markup.' };
  }

  if (!LETTER.test(normalized)) {
    return { error: 'Name must contain at least one letter.' };
  }

  if (!SUPPORTED_SCRIPT.test(normalized)) {
    return { error: 'Name must use Khmer or Latin script.' };
  }

  return { value: normalized };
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
  @ApiBody({
    description: 'Pair of Khmer or Latin names to compare.',
    schema: {
      type: 'object',
      required: ['firstName', 'secondName'],
      properties: {
        firstName: { type: 'string', example: 'kou sum saruet' },
        secondName: { type: 'string', example: 'Koh Som Saroeut' },
      },
    },
  })
  @ApiOkResponse({ description: 'Name similarity evidence returned by FastAPI.' })
  @ApiBadGatewayResponse({ description: 'The internal NLP service failed or was unavailable.' })
  async compare(@Body() body: unknown) {
    if (!isRecord(body)) {
      throw new BadRequestException({
        message: 'Request body must be a JSON object.',
        details: [],
      });
    }

    const details: FieldIssue[] = Object.keys(body)
      .filter((key) => !ALLOWED_FIELDS.has(key))
      .map((field) => ({ field, message: 'Field is not allowed.' }));

    const firstName = validateName(body.firstName);
    const secondName = validateName(body.secondName);

    if ('error' in firstName) {
      details.push({ field: 'firstName', message: firstName.error });
    }

    if ('error' in secondName) {
      details.push({ field: 'secondName', message: secondName.error });
    }

    if (details.length > 0 || !('value' in firstName) || !('value' in secondName)) {
      throw invalidInput(details);
    }

    const result = await this.nlp.compare(firstName.value, secondName.value);

    return {
      success: true,
      data: toPublicCompareResult(result, firstName.value, secondName.value),
    };
  }

  @Post('duplicates/check')
  @HttpCode(200)
  @ApiOperation({ summary: 'Compare one name against a bounded list of candidates' })
  @ApiBody({
    description: 'One Khmer or Latin name and up to 50 candidate names.',
    schema: {
      type: 'object',
      required: ['name', 'candidates'],
      properties: {
        name: { type: 'string', example: 'សុខ ដារ៉ា' },
        candidates: {
          type: 'array',
          minItems: 1,
          maxItems: MAX_DUPLICATE_CANDIDATES,
          items: { type: 'string' },
        },
      },
    },
  })
  @ApiOkResponse({ description: 'Per-candidate component scores and best match.' })
  @ApiBadGatewayResponse({ description: 'The internal NLP service failed or was unavailable.' })
  async checkDuplicates(@Body() body: unknown) {
    if (!isRecord(body)) {
      throw invalidDuplicateInput([]);
    }

    const details: FieldIssue[] = Object.keys(body)
      .filter((key) => key !== 'name' && key !== 'candidates')
      .map((field) => ({ field, message: 'Field is not allowed.' }));
    const name = validateName(body.name);
    if ('error' in name) {
      details.push({ field: 'name', message: name.error });
    }

    const candidates: string[] = [];
    if (!Array.isArray(body.candidates)) {
      details.push({ field: 'candidates', message: 'Candidates must be an array.' });
    } else {
      if (body.candidates.length === 0 || body.candidates.length > MAX_DUPLICATE_CANDIDATES) {
        details.push({
          field: 'candidates',
          message: `Provide between 1 and ${MAX_DUPLICATE_CANDIDATES} candidate names.`,
        });
      }
      body.candidates.forEach((candidate, index) => {
        const result = validateName(candidate);
        if ('error' in result) {
          details.push({ field: `candidates[${index}]`, message: result.error });
        } else {
          candidates.push(result.value);
        }
      });
    }

    if (details.length > 0 || !('value' in name)) {
      throw invalidDuplicateInput(details);
    }

    return {
      success: true,
      data: await this.nlp.checkDuplicates(name.value, candidates),
    };
  }

  @Post('romanize')
  @HttpCode(200)
  @ApiOperation({ summary: 'Romanize a Khmer name through the internal NLP service' })
  @ApiBody({
    description: 'Khmer name to romanize into Latin spelling candidates.',
    schema: {
      type: 'object',
      required: ['khmerName'],
      properties: {
        khmerName: { type: 'string', example: 'សុខ ដារ៉ា' },
      },
    },
  })
  @ApiOkResponse({ description: 'Romanized Latin candidate(s) returned by FastAPI.' })
  @ApiBadGatewayResponse({ description: 'The internal NLP service failed or was unavailable.' })
  async romanize(@Body() body: unknown) {
    if (!isRecord(body)) {
      throw new BadRequestException({
        message: 'Request body must be a JSON object.',
        details: [],
      });
    }

    const details: FieldIssue[] = Object.keys(body)
      .filter((key) => key !== 'khmerName')
      .map((field) => ({ field, message: 'Field is not allowed.' }));

    const khmerName = validateName(body.khmerName);
    if ('error' in khmerName) {
      details.push({ field: 'khmerName', message: khmerName.error });
    }

    if (details.length > 0 || !('value' in khmerName)) {
      throw new BadRequestException({
        message: 'Invalid romanization input.',
        details,
      });
    }

    const result = await this.nlp.romanize(khmerName.value);

    return {
      success: true,
      data: result,
    };
  }
}
