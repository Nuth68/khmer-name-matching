import { Inject, Injectable, Logger } from '@nestjs/common';
import { Pool } from 'pg';
import { PG_POOL } from '../database/database.module.js';
import { parseUtf8IdentityCsv, parseXlsxIdentityRows } from './csv-parser.js';
import { validateCsvIdentityRow } from './import.dto.js';

export interface CsvImportRowError {
  row: number;
  externalRef?: string;
  code: string;
  reason: string;
}

export interface CsvImportSummary {
  totalRows: number;
  acceptedCount: number;
  rejectedCount: number;
  rejectedRows: CsvImportRowError[];
}

@Injectable()
export class ImportService {
  private readonly logger = new Logger(ImportService.name);

  constructor(@Inject(PG_POOL) private readonly pool: Pool) {}

  async importCsv(
    buffer: Buffer,
    actor: { id: string; organizationId: string },
    filename = '',
  ): Promise<CsvImportSummary> {
    const isXlsx = filename.toLowerCase().endsWith('.xlsx');
    const { rows } = isXlsx
      ? await parseXlsxIdentityRows(buffer)
      : parseUtf8IdentityCsv(buffer);
    const seenRefs = new Set<string>();
    const rejectedRows: CsvImportRowError[] = [];
    let acceptedCount = 0;

    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');

      for (const parsed of rows) {
        const rawRef = (parsed.values.external_ref ?? '').trim();
        const validated = validateCsvIdentityRow(parsed.values, parsed.rowNumber);
        if (!validated.ok) {
          rejectedRows.push({
            row: parsed.rowNumber,
            externalRef: rawRef || undefined,
            code: validated.code,
            reason: validated.reason,
          });
          continue;
        }

        const item = validated.data;
        if (seenRefs.has(item.externalRef)) {
          rejectedRows.push({
            row: parsed.rowNumber,
            externalRef: item.externalRef,
            code: 'IN_FILE_DUPLICATE_REF',
            reason: 'Duplicate external_ref repeated within the same CSV file.',
          });
          continue;
        }
        seenRefs.add(item.externalRef);

        const savepoint = `sp_row_${parsed.rowNumber}`;
        await client.query(`SAVEPOINT ${savepoint}`);
        try {
          const dupCheck = await client.query<{ id: string }>(
            `SELECT id FROM identity_records WHERE organization_id = $1 AND external_ref = $2 LIMIT 1`,
            [actor.organizationId, item.externalRef],
          );
          if (dupCheck.rows.length > 0) {
            await client.query(`ROLLBACK TO SAVEPOINT ${savepoint}`);
            rejectedRows.push({
              row: parsed.rowNumber,
              externalRef: item.externalRef,
              code: 'DUPLICATE_EXTERNAL_REF',
              reason: 'external_ref already exists in organization (no auto-merge).',
            });
            continue;
          }

          const insertedRecord = await client.query<{ id: string }>(
            `INSERT INTO identity_records (
               organization_id, external_ref, status, date_of_birth, gender, created_by, updated_by
             ) VALUES ($1, $2, 'active', $3, $4, $5, $5)
             RETURNING id`,
            [actor.organizationId, item.externalRef, item.dateOfBirth, item.gender, actor.id],
          );
          const recordId = insertedRecord.rows[0].id;

          if (item.khmerName && item.khmerNormalized) {
            await client.query(
              `INSERT INTO identity_names (
                 identity_record_id, script, name_type, full_name, normalized_full_name, is_primary
               ) VALUES ($1, 'khmer', 'primary', $2, $3, true)`,
              [recordId, item.khmerName, item.khmerNormalized],
            );
          }

          if (item.latinName && item.latinNormalized) {
            const latinIsPrimary = !item.khmerName;
            await client.query(
              `INSERT INTO identity_names (
                 identity_record_id, script, name_type, full_name, normalized_full_name, romanization_source, is_primary
               ) VALUES ($1, 'latin', $2, $3, $4, 'user_input', $5)`,
              [
                recordId,
                latinIsPrimary ? 'primary' : 'transliteration',
                item.latinName,
                item.latinNormalized,
                latinIsPrimary,
              ],
            );
          }

          await client.query(`RELEASE SAVEPOINT ${savepoint}`);
          acceptedCount += 1;
        } catch (err) {
          await client.query(`ROLLBACK TO SAVEPOINT ${savepoint}`);
          rejectedRows.push({
            row: parsed.rowNumber,
            externalRef: item.externalRef,
            code: 'PERSISTENCE_ERROR',
            reason: err instanceof Error ? err.message : 'Failed to store row.',
          });
        }
      }

      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }

    this.logger.log(
      JSON.stringify({
        event: 'IDENTITY_CSV_IMPORT',
        actorId: actor.id,
        totalRows: rows.length,
        acceptedCount,
        rejectedCount: rejectedRows.length,
        outcome: rejectedRows.length === 0 ? 'SUCCESS' : 'PARTIAL',
      }),
    );

    return {
      totalRows: rows.length,
      acceptedCount,
      rejectedCount: rejectedRows.length,
      rejectedRows,
    };
  }
}
