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
        mergePlan: {
          type: 'string',
          description: 'Optional duplicate-review decisions to apply transactionally with the import.',
        },
      },
    },
  })
  async importCsv(
    @UploadedFile() file: UploadedCsvFile | undefined,
    @Body('mergePlan') mergePlanJson: string | undefined,
    @Req() req: AuthenticatedRequest,
  ) {
    if (!file) {
      throw new BadRequestException({
        message: 'CSV file upload is required (field name: file).',
        details: [{ field: 'file', message: 'File is required.' }],
      });
    }

    let mergePlan: unknown;
    if (mergePlanJson !== undefined) {
      try {
        mergePlan = JSON.parse(mergePlanJson) as unknown;
      } catch {
        throw new BadRequestException('Import merge plan must be valid JSON.');
      }
    }

    const summary = await this.importService.importCsv(
      file.buffer,
      {
        id: req.user.id,
        organizationId: req.user.organizationId,
      },
      file.originalname,
      mergePlan,
    );

    return {
      success: true,
      data: summary,
    };
  }
}
