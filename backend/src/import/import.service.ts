import { BadRequestException, Inject, Injectable, Logger } from '@nestjs/common';
import { Pool, type PoolClient } from 'pg';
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
  mergedCount: number;
  rejectedRows: CsvImportRowError[];
}

type ImportMergePlan = {
  skipRows: number[];
  rowOverrides: Array<{ rowNumber: number; values: Record<string, string> }>;
  existingUpdates: Array<{ identifier: string; values: Record<string, string> }>;
};

type IdentityMergeFields = {
  khmer_name: string;
  latin_name: string;
  date_of_birth: string;
  gender: string;
};

const MERGE_FIELD_NAMES = new Set([
  'khmer_name',
  'latin_name',
  'date_of_birth',
  'gender',
]);

function readMergeValues(
  value: unknown,
  allowExternalRef = false,
): Record<string, string> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new BadRequestException('Import merge values must be an object.');
  }
  const values = value as Record<string, unknown>;
  const normalized: Record<string, string> = {};
  for (const [field, rawValue] of Object.entries(values)) {
    if (
      (!MERGE_FIELD_NAMES.has(field) && !(allowExternalRef && field === 'external_ref')) ||
      typeof rawValue !== 'string'
    ) {
      throw new BadRequestException('Import merge values contain an unsupported field or value.');
    }
    normalized[field] = rawValue.trim();
  }
  return normalized;
}

function readMergePlan(value: unknown, rowNumbers: Set<number>): ImportMergePlan {
  if (value === undefined || value === null) {
    return { skipRows: [], rowOverrides: [], existingUpdates: [] };
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new BadRequestException('Import merge plan must be an object.');
  }
  const plan = value as Record<string, unknown>;
  const skipRows = plan.skipRows;
  const rowOverrides = plan.rowOverrides;
  const existingUpdates = plan.existingUpdates;
  if (
    !Array.isArray(skipRows) ||
    !Array.isArray(rowOverrides) ||
    !Array.isArray(existingUpdates) ||
    !skipRows.every((row) => Number.isInteger(row) && rowNumbers.has(row as number))
  ) {
    throw new BadRequestException('Import merge plan contains invalid row numbers or fields.');
  }

  const overrides = rowOverrides.map((entry) => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      throw new BadRequestException('Import row merge is invalid.');
    }
    const item = entry as Record<string, unknown>;
    if (!Number.isInteger(item.rowNumber) || !rowNumbers.has(item.rowNumber as number)) {
      throw new BadRequestException('Import row merge references a missing row.');
    }
    return {
      rowNumber: item.rowNumber as number,
      values: readMergeValues(item.values, true),
    };
  });
  const skipped = new Set(skipRows as number[]);
  if (
    new Set(skipRows as number[]).size !== skipRows.length ||
    new Set(overrides.map((item) => item.rowNumber)).size !== overrides.length ||
    overrides.some((item) => skipped.has(item.rowNumber)) ||
    skipRows.length < overrides.length
  ) {
    throw new BadRequestException('Import merge plan contains conflicting row instructions.');
  }

  const updates = existingUpdates.map((entry) => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      throw new BadRequestException('Saved-record merge is invalid.');
    }
    const item = entry as Record<string, unknown>;
    if (typeof item.identifier !== 'string' || !item.identifier.trim()) {
      throw new BadRequestException('Saved-record merge requires a record identifier.');
    }
    return {
      identifier: item.identifier.trim(),
      values: readMergeValues(item.values),
    };
  });
  if (new Set(updates.map((item) => item.identifier)).size !== updates.length) {
    throw new BadRequestException('Import merge plan repeats a saved record.');
  }
  if (skipRows.length > 0 && overrides.length + updates.length === 0) {
    throw new BadRequestException('Skipped import rows must be included in a reviewed merge.');
  }
  if (updates.length > skipRows.length) {
    throw new BadRequestException('Each saved-record merge must include a skipped import row.');
  }

  return { skipRows: [...(skipRows as number[])], rowOverrides: overrides, existingUpdates: updates };
}

@Injectable()
export class ImportService {
  private readonly logger = new Logger(ImportService.name);

  constructor(@Inject(PG_POOL) private readonly pool: Pool) {}

  async importCsv(
    buffer: Buffer,
    actor: { id: string; organizationId: string },
    filename = '',
    mergePlanInput?: unknown,
  ): Promise<CsvImportSummary> {
    const isXlsx = filename.toLowerCase().endsWith('.xlsx');
    const parsed = isXlsx
      ? await parseXlsxIdentityRows(buffer)
      : parseUtf8IdentityCsv(buffer);
    const { rows } = parsed;
    const mergePlan = readMergePlan(
      mergePlanInput,
      new Set(rows.map((row) => row.rowNumber)),
    );
    const rowOverrides = new Map(
      mergePlan.rowOverrides.map((item) => [item.rowNumber, item.values]),
    );
    const mergedTargetRows = new Set(rowOverrides.keys());
    rows.forEach((row) => Object.assign(row.values, rowOverrides.get(row.rowNumber)));
    for (const override of mergePlan.rowOverrides) {
      const row = rows.find((item) => item.rowNumber === override.rowNumber);
      if (!row) continue;
      const validated = validateCsvIdentityRow(row.values, row.rowNumber);
      if (!validated.ok) {
        throw new BadRequestException(
          `Merged CSV row ${row.rowNumber} is invalid: ${validated.reason}`,
        );
      }
    }
    const skippedRows = new Set(mergePlan.skipRows);
    const seenRefs = new Set<string>();
    const rejectedRows: CsvImportRowError[] = [];
    let acceptedCount = 0;
    let mergedCount = 0;

    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');

      for (const update of mergePlan.existingUpdates) {
        await this.mergeIntoExistingRecord(client, actor, update);
      }

      for (const parsed of rows) {
        if (skippedRows.has(parsed.rowNumber)) {
          mergedCount += 1;
          continue;
        }

        const rawRef = (parsed.values.external_ref ?? '').trim();
        const validated = validateCsvIdentityRow(parsed.values, parsed.rowNumber);
        if (!validated.ok) {
          if (mergedTargetRows.has(parsed.rowNumber)) {
            throw new BadRequestException(
              `Merged CSV row ${parsed.rowNumber} is invalid: ${validated.reason}`,
            );
          }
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
          if (mergedTargetRows.has(parsed.rowNumber)) {
            throw new BadRequestException(
              `Merged CSV row ${parsed.rowNumber} conflicts with another external reference.`,
            );
          }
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
          let resolvedExternalRef = item.externalRef;
          if (dupCheck.rows.length > 0) {
            if (mergedTargetRows.has(parsed.rowNumber)) {
              throw new BadRequestException(
                `Merged CSV row ${parsed.rowNumber} conflicts with an existing external reference.`,
              );
            }
            let suffix = 1;
            let foundUnique = false;
            while (suffix <= 1000) {
              const tag = `-dup${suffix}`;
              const candidate = `${item.externalRef.slice(0, 64 - tag.length)}${tag}`;
              if (!seenRefs.has(candidate)) {
                const candidateCheck = await client.query<{ id: string }>(
                  `SELECT id FROM identity_records WHERE organization_id = $1 AND external_ref = $2 LIMIT 1`,
                  [actor.organizationId, candidate],
                );
                if (candidateCheck.rows.length === 0) {
                  resolvedExternalRef = candidate;
                  seenRefs.add(candidate);
                  foundUnique = true;
                  break;
                }
              }
              suffix += 1;
            }
            if (!foundUnique) {
              await client.query(`ROLLBACK TO SAVEPOINT ${savepoint}`);
              rejectedRows.push({
                row: parsed.rowNumber,
                externalRef: item.externalRef,
                code: 'DUPLICATE_EXTERNAL_REF',
                reason: 'external_ref already exists in organization and no unique suffix was available.',
              });
              continue;
            }
          }

          const insertedRecord = await client.query<{ id: string }>(
            `INSERT INTO identity_records (
               organization_id, external_ref, status, date_of_birth, gender, created_by, updated_by
             ) VALUES ($1, $2, 'active', $3, $4, $5, $5)
             RETURNING id`,
            [actor.organizationId, resolvedExternalRef, item.dateOfBirth, item.gender, actor.id],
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
          if (mergedTargetRows.has(parsed.rowNumber)) {
            throw err;
          }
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
        mergedCount,
        outcome: rejectedRows.length === 0 ? 'SUCCESS' : 'PARTIAL',
      }),
    );

    return {
      totalRows: rows.length,
      acceptedCount,
      rejectedCount: rejectedRows.length,
      mergedCount,
      rejectedRows,
    };
  }

  private async mergeIntoExistingRecord(
    client: PoolClient,
    actor: { id: string; organizationId: string },
    update: ImportMergePlan['existingUpdates'][number],
  ): Promise<void> {
    const { rows } = await client.query<{
      id: string;
      external_ref: string | null;
      date_of_birth: string | null;
      gender: string | null;
      khmer_name: string | null;
      khmer_name_id: string | null;
      latin_name: string | null;
      latin_name_id: string | null;
    }>(
      `SELECT r.id, r.external_ref, to_char(r.date_of_birth, 'YYYY-MM-DD') AS date_of_birth,
        r.gender,
        (SELECT n.id FROM identity_names n
         WHERE n.identity_record_id = r.id AND n.script = 'khmer' AND n.name_type = 'primary'
         LIMIT 1) AS khmer_name_id,
        (SELECT n.full_name FROM identity_names n
         WHERE n.identity_record_id = r.id AND n.script = 'khmer' AND n.name_type = 'primary'
         LIMIT 1) AS khmer_name,
        (SELECT n.id FROM identity_names n
         WHERE n.identity_record_id = r.id AND n.script = 'latin'
         ORDER BY n.is_primary DESC, n.created_at ASC LIMIT 1) AS latin_name_id,
        (SELECT n.full_name FROM identity_names n
         WHERE n.identity_record_id = r.id AND n.script = 'latin'
         ORDER BY n.is_primary DESC, n.created_at ASC LIMIT 1) AS latin_name
       FROM identity_records r
       WHERE r.organization_id = $1
         AND (r.id::text = lower($2) OR r.external_ref = $2)
       LIMIT 1 FOR UPDATE`,
      [actor.organizationId, update.identifier],
    );
    const existing = rows[0];
    if (!existing) {
      throw new BadRequestException(
        `Saved record ${update.identifier} could not be found for import merge.`,
      );
    }

    const merged: IdentityMergeFields = {
      khmer_name: update.values.khmer_name || existing.khmer_name || '',
      latin_name: update.values.latin_name || existing.latin_name || '',
      date_of_birth: update.values.date_of_birth || existing.date_of_birth || '',
      gender: update.values.gender || existing.gender || '',
    };
    const validated = validateCsvIdentityRow(
      {
        external_ref: existing.external_ref ?? update.identifier,
        ...merged,
      },
      1,
    );
    if (!validated.ok) {
      throw new BadRequestException(
        `Saved record ${update.identifier} cannot be merged: ${validated.reason}`,
      );
    }

    await client.query(
      `UPDATE identity_records
       SET date_of_birth = $3,
           gender = $4,
           updated_by = $5
       WHERE id = $1 AND organization_id = $2`,
      [
        existing.id,
        actor.organizationId,
        validated.data.dateOfBirth,
        validated.data.gender,
        actor.id,
      ],
    );

    if (existing.khmer_name_id && validated.data.khmerName && validated.data.khmerNormalized) {
      await client.query(
        `UPDATE identity_names
         SET full_name = $2, normalized_full_name = $3
         WHERE id = $1 AND identity_record_id = $4`,
        [
          existing.khmer_name_id,
          validated.data.khmerName,
          validated.data.khmerNormalized,
          existing.id,
        ],
      );
    } else if (validated.data.khmerName && validated.data.khmerNormalized) {
      if (existing.latin_name) {
        await client.query(
          `UPDATE identity_names
           SET is_primary = false, name_type = 'transliteration'
           WHERE identity_record_id = $1 AND is_primary AND script <> 'khmer'`,
          [existing.id],
        );
      }
      await client.query(
        `INSERT INTO identity_names
         (identity_record_id, script, name_type, full_name, normalized_full_name, is_primary)
         VALUES ($1, 'khmer', 'primary', $2, $3, true)`,
        [existing.id, validated.data.khmerName, validated.data.khmerNormalized],
      );
    }
    if (
      existing.latin_name_id &&
      validated.data.latinName &&
      validated.data.latinNormalized
    ) {
      await client.query(
        `UPDATE identity_names
         SET full_name = $2, normalized_full_name = $3
         WHERE id = $1 AND identity_record_id = $4`,
        [
          existing.latin_name_id,
          validated.data.latinName,
          validated.data.latinNormalized,
          existing.id,
        ],
      );
    } else if (validated.data.latinName && validated.data.latinNormalized) {
      await client.query(
        `INSERT INTO identity_names
         (identity_record_id, script, name_type, full_name, normalized_full_name, is_primary)
         VALUES ($1, 'latin', 'transliteration', $2, $3, false)`,
        [existing.id, validated.data.latinName, validated.data.latinNormalized],
      );
    }
  }
}
