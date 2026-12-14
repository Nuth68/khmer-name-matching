import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Response } from 'express';

export type ApiErrorCode =
  | 'VALIDATION_ERROR'
  | 'UNAUTHENTICATED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'PAYLOAD_TOO_LARGE'
  | 'RATE_LIMITED'
  | 'INTERNAL_ERROR'
  | 'NLP_BAD_RESPONSE'
  | 'NLP_UNAVAILABLE'
  | 'NLP_TIMEOUT';

const STATUS_CODES: Record<number, ApiErrorCode> = {
  [HttpStatus.BAD_REQUEST]: 'VALIDATION_ERROR',
  [HttpStatus.UNAUTHORIZED]: 'UNAUTHENTICATED',
  [HttpStatus.FORBIDDEN]: 'FORBIDDEN',
  [HttpStatus.NOT_FOUND]: 'NOT_FOUND',
  [HttpStatus.CONFLICT]: 'CONFLICT',
  [HttpStatus.PAYLOAD_TOO_LARGE]: 'PAYLOAD_TOO_LARGE',
  [HttpStatus.TOO_MANY_REQUESTS]: 'RATE_LIMITED',
  [HttpStatus.BAD_GATEWAY]: 'NLP_BAD_RESPONSE',
  [HttpStatus.SERVICE_UNAVAILABLE]: 'NLP_UNAVAILABLE',
  [HttpStatus.GATEWAY_TIMEOUT]: 'NLP_TIMEOUT',
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function statusOf(exception: unknown): number {
  if (exception instanceof HttpException) {
    return exception.getStatus();
  }

  if (isRecord(exception) && typeof exception.status === 'number') {
    const status = exception.status;

    if (status >= 400 && status <= 599) {
      return status;
    }
  }

  return HttpStatus.INTERNAL_SERVER_ERROR;
}

function codeOf(status: number): ApiErrorCode {
  return STATUS_CODES[status] ?? (status >= 500 ? 'INTERNAL_ERROR' : 'VALIDATION_ERROR');
}

function detailsOf(body: unknown): unknown[] {
  if (isRecord(body) && Array.isArray(body.details)) {
    return body.details;
  }

  return [];
}

function messageOf(exception: unknown, status: number): string {
  if (!(exception instanceof HttpException)) {
    if (status === HttpStatus.PAYLOAD_TOO_LARGE) {
      return 'Request body is too large.';
    }

    if (status === HttpStatus.BAD_REQUEST) {
      return 'Malformed request body.';
    }

    return 'Internal server error';
  }

  const body = exception.getResponse();
  const rawMessage =
    typeof body === 'string'
      ? body
      : isRecord(body) && 'message' in body
        ? body.message
        : exception.message;

  if (Array.isArray(rawMessage)) {
    return rawMessage.join('; ');
  }

  return typeof rawMessage === 'string' ? rawMessage : exception.message;
}

/**
 * Return the approved `{ success: false, error: { code, message, details } }`
 * envelope for every API failure (see `docs/api/API-CONTRACT-v1.md`).
 *
 * Transport failures from the internal NLP client map to stable codes so the
 * React adapter can distinguish validation from upstream outages.
 */
@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(ApiExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();
    const status = statusOf(exception);
    const body = exception instanceof HttpException ? exception.getResponse() : undefined;

    if (!(exception instanceof HttpException)) {
      this.logger.error(
        exception instanceof Error ? exception.message : 'Unexpected error',
        exception instanceof Error ? exception.stack : undefined,
      );
    }

    response.status(status).json({
      success: false,
      error: {
        code: codeOf(status),
        message: messageOf(exception, status),
        details: detailsOf(body),
      },
    });
  }
}
