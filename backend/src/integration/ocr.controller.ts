import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  Controller,
  HttpCode,
  PayloadTooLargeException,
  Post,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard, type AuthenticatedRequest } from '../auth/jwt-auth.guard.js';
import { Roles } from '../auth/roles.decorator.js';
import { RolesGuard } from '../auth/roles.guard.js';
import { readNlpConfig } from '../nlp/nlp.config.js';
import { CloudinaryStorageService } from '../storage/cloudinary-storage.service.js';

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
  constructor(private readonly storage: CloudinaryStorageService) {}

  @Post('ocr')
  @HttpCode(200)
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_IMAGE_BYTES + 1 } }))
  @ApiOperation({ summary: 'Extract Khmer and Latin text from one document photo' })
  @ApiConsumes('multipart/form-data')
  async extract(@UploadedFile() file: UploadedImage | undefined, @Req() req: AuthenticatedRequest) {
    if (!file?.buffer?.length) throw new BadRequestException('A PNG or JPEG image is required.');
    if (file.size > MAX_IMAGE_BYTES) throw new PayloadTooLargeException('Image must be at most 5 MB.');

    const png = file.buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    const jpeg = file.buffer.subarray(0, 3).equals(Buffer.from([255, 216, 255]));
    if (!(png && file.mimetype === 'image/png') && !(jpeg && file.mimetype === 'image/jpeg')) {
      throw new BadRequestException('Upload a PNG or JPEG image with a matching content type.');
    }

    const stored = await this.storage.upload(file.buffer, {
      resourceType: 'image',
      mimeType: file.mimetype,
      folder: 'live-scans',
      fileName: 'scan',
      publicId: `khmer-name-matching/live-scans/${req.user.organizationId}/${randomUUID()}`,
    });

    const token = process.env.OCR_SERVICE_TOKEN?.trim();
    if (!token) {
      return { success: true, data: { text: null, ocrError: 'OCR is not configured.', scanAssetId: stored.assetId } };
    }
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
      return { success: true, data: { text: null, ocrError: 'OCR is unavailable.', scanAssetId: stored.assetId } };
    }
    if (response.status === 400) {
      return { success: true, data: { text: null, ocrError: 'The image could not be decoded.', scanAssetId: stored.assetId } };
    }
    if (response.status === 413) {
      return { success: true, data: { text: null, ocrError: 'Image dimensions are too large.', scanAssetId: stored.assetId } };
    }
    if (!response.ok) {
      return { success: true, data: { text: null, ocrError: 'OCR is unavailable.', scanAssetId: stored.assetId } };
    }

    const body: unknown = await response.json().catch(() => null);
    if (!body || typeof body !== 'object' || !('text' in body) || typeof body.text !== 'string' || body.text.length > 30_000) {
      return { success: true, data: { text: null, ocrError: 'OCR returned an invalid response.', scanAssetId: stored.assetId } };
    }
    return { success: true, data: { text: body.text, ocrError: null, scanAssetId: stored.assetId } };
  }
}
