import {
  BadGatewayException,
  BadRequestException,
  Controller,
  HttpCode,
  PayloadTooLargeException,
  Post,
  ServiceUnavailableException,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { Roles } from '../auth/roles.decorator.js';
import { RolesGuard } from '../auth/roles.guard.js';
import { readNlpConfig } from '../nlp/nlp.config.js';

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

interface UploadedImage {
  buffer: Buffer;
  size: number;
  mimetype: string;
}

@ApiTags('Document Scanning')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN', 'REVIEWER', 'SUPERADMIN')
@Controller('api/v1/scans')
export class OcrController {
  @Post('ocr')
  @HttpCode(200)
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_IMAGE_BYTES + 1 } }))
  @ApiOperation({ summary: 'Extract Khmer and Latin text from one document photo' })
  @ApiConsumes('multipart/form-data')
  async extract(@UploadedFile() file: UploadedImage | undefined) {
    if (!file?.buffer?.length) throw new BadRequestException('A PNG or JPEG image is required.');
    if (file.size > MAX_IMAGE_BYTES) throw new PayloadTooLargeException('Image must be at most 5 MB.');

    const png = file.buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    const jpeg = file.buffer.subarray(0, 3).equals(Buffer.from([255, 216, 255]));
    if (!(png && file.mimetype === 'image/png') && !(jpeg && file.mimetype === 'image/jpeg')) {
      throw new BadRequestException('Upload a PNG or JPEG image with a matching content type.');
    }

    const token = process.env.OCR_SERVICE_TOKEN?.trim();
    if (!token) throw new ServiceUnavailableException('OCR is not configured.');
    const { baseUrl } = readNlpConfig();
    const form = new FormData();
    form.append('file', new Blob([new Uint8Array(file.buffer)], { type: file.mimetype }), 'document');

    let response: Response;
    try {
      response = await fetch(`${baseUrl}/api/ocr/extract`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: form,
        signal: AbortSignal.timeout(30_000),
      });
    } catch {
      throw new ServiceUnavailableException('OCR is unavailable.');
    }
    if (response.status === 400) throw new BadRequestException('The image could not be decoded.');
    if (response.status === 413) throw new PayloadTooLargeException('Image dimensions are too large.');
    if (!response.ok) throw new ServiceUnavailableException('OCR is unavailable.');

    const body: unknown = await response.json().catch(() => null);
    if (!body || typeof body !== 'object' || !('text' in body) || typeof body.text !== 'string' || body.text.length > 30_000) {
      throw new BadGatewayException('OCR returned an invalid response.');
    }
    return { success: true, data: { text: body.text } };
  }
}
