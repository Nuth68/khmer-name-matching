import {
  BadRequestException,
  Body,
  Controller,
  HttpCode,
  Post,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard, type AuthenticatedRequest } from '../auth/jwt-auth.guard.js';
import { Roles } from '../auth/roles.decorator.js';
import { RolesGuard } from '../auth/roles.guard.js';
import { MAX_CSV_BYTES } from './csv-parser.js';
import { readApprovedMapping, readDatabaseTable, readFileTable } from './import-columns.js';
import { ImportService } from './import.service.js';

interface UploadedCsvFile {
  originalname: string;
  buffer: Buffer;
  size: number;
  mimetype?: string;
}

@ApiTags('Identities')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('SUPERADMIN', 'ADMIN')
@Controller('api/v1/identities')
export class ImportController {
  constructor(private readonly importService: ImportService) {}

  @Post('import/preview')
  @HttpCode(200)
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_CSV_BYTES + 1 } }))
  async previewFile(
    @UploadedFile() file: UploadedCsvFile | undefined,
    @Body('headerRow') rawHeaderRow: unknown,
    @Req() req: AuthenticatedRequest,
  ) {
    if (!file) throw new BadRequestException('Choose a file to preview.');
    const headerRow = rawHeaderRow === undefined ? undefined : Number(rawHeaderRow);
    if (headerRow !== undefined && (typeof rawHeaderRow !== 'string'
      || !/^\d+$/.test(rawHeaderRow) || !Number.isSafeInteger(headerRow))) {
      throw new BadRequestException('Choose a positive header row, or 0 when the file has no headers.');
    }
    const table = await readFileTable(file.buffer, file.originalname, headerRow);
    return { success: true, data: await this.importService.preview(table, req.user.organizationId) };
  }

  @Post('import/records/preview')
  @HttpCode(200)
  async previewRecords(@Body() body: { columns?: unknown; rows?: unknown } | undefined, @Req() req: AuthenticatedRequest) {
    const table = readDatabaseTable(body?.columns, body?.rows);
    return { success: true, data: await this.importService.preview(table, req.user.organizationId) };
  }

  @Post('import/records')
  @HttpCode(200)
  async importRecords(
    @Body() body: { columns?: unknown; rows?: unknown; mapping?: unknown } | undefined,
    @Req() req: AuthenticatedRequest,
  ) {
    const table = readDatabaseTable(body?.columns, body?.rows);
    const mapping = readApprovedMapping(body?.mapping);
    return { success: true, data: await this.importService.importMappedTable(table, req.user, mapping) };
  }

  @Post('import')
  @HttpCode(200)
  @UseInterceptors(
    FileInterceptor('file', {
      // The multipart parser rejects at its cutoff. The file parser accepts exactly MAX_CSV_BYTES.
      limits: { fileSize: MAX_CSV_BYTES + 1 },
    }),
  )
  @ApiOperation({ summary: 'Import identity records from UTF-8 CSV or XLSX (Admin only)' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file'],
      properties: {
        file: { type: 'string', format: 'binary' },
        mapping: { type: 'string', description: 'Approved mapping JSON returned by the preview workflow.' },
      },
    },
  })
  async importCsv(
    @UploadedFile() file: UploadedCsvFile | undefined,
    @Body('mapping') rawMapping: unknown,
    @Req() req: AuthenticatedRequest,
  ) {
    if (!file) {
      throw new BadRequestException({
        message: 'CSV file upload is required (field name: file).',
        details: [{ field: 'file', message: 'File is required.' }],
      });
    }

    const summary = await this.importService.importCsv(
      file.buffer,
      {
        id: req.user.id,
        organizationId: req.user.organizationId,
      },
      file.originalname,
      rawMapping === undefined ? undefined : readApprovedMapping(rawMapping),
    );

    return {
      success: true,
      data: summary,
    };
  }
}
