import { BadRequestException, Inject, Injectable, Logger } from '@nestjs/common';
import { Pool } from 'pg';
import { PG_POOL } from '../database/database.module.js';
import { NlpService } from '../nlp/nlp.service.js';
import { canonicalizeCsvHeader, parseUtf8IdentityCsv, parseXlsxIdentityRows } from './csv-parser.js';
import { IMPORT_FIELDS, NAME_FIELDS, readFileTable, sampleColumns, type ApprovedMapping, type ImportField, type ImportTable } from './import-columns.js';
import { validateCsvIdentityRow } from './import.dto.js';
import { projectMappedRow } from './mapped-names.js';

type ImportActor = { id: string; organizationId: string };
type ImportRow = {
  rowNumber: number;
  values: Record<string, string>;
  mappedNames?: ReturnType<typeof projectMappedRow>['mappedNames'];
  error?: string;
};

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

  constructor(@Inject(PG_POOL) private readonly pool: Pool, private readonly nlp: NlpService) {}

  async preview(table: ImportTable, organizationId: string) {
    const samples = sampleColumns(table);
    const [detection, templates] = await Promise.all([
      this.nlp.detectImportColumns(samples).catch(() => null),
      this.pool.query<{ name: string; fields: ImportField[] }>(
        'SELECT name, fields FROM import_mapping_templates WHERE organization_id = $1 AND signature = $2 ORDER BY name',
        [organizationId, table.signature],
      ),
    ]);
    const columns = samples.map((column) => {
      const ai = detection?.predictions.get(column.index);
      const header = table.headers[column.index];
      const literal = (ai ? header.trim().toLowerCase() : canonicalizeCsvHeader(header)) as ImportField;
      const explicit = IMPORT_FIELDS.includes(literal) ? literal : null;
      const suggested = IMPORT_FIELDS.includes(ai?.field as ImportField) ? ai?.field as ImportField : null;
      const autoField = ai?.automatic && ai.confidence === 'high' ? suggested : null;
      // Literal contract fields are valid explicit mappings. Give the AI's
      // script evidence precedence when a labeled name has conflicting values.
      const scriptConflict = (explicit === 'khmer_name' || explicit === 'latin_name')
        && ai && ai.script !== 'unknown' && !explicit.startsWith(ai.script);
      const nameConflict = explicit && NAME_FIELDS.has(explicit) && ai?.nonNameEvidence;
      return {
        ...column, header, ai: ai ?? null,
        assignedField: explicit && !scriptConflict && !nameConflict ? explicit : autoField ?? 'ignore',
        suggestedField: suggested,
      };
    });
    for (const field of ['external_ref', 'date_of_birth', 'gender']) {
      const matches = columns.filter((column) => column.assignedField === field);
      if (matches.length > 1) matches.forEach((column) => { column.assignedField = 'ignore'; });
    }
    return {
      headerRow: table.headerRow, signature: table.signature, totalRows: table.rows.length,
      model: detection?.model ?? null, columns, templates: templates.rows,
      previewRows: table.rows.slice(0, 5).map(({ rowNumber, cells }) => ({
        rowNumber,
        cells: Array.from({ length: table.headers.length }, (_, index) =>
          Array.from(cells[index] ?? '').slice(0, 180).join(''),
        ),
      })),
    };
  }

  importMappedTable(table: ImportTable, actor: ImportActor, mapping: ApprovedMapping) {
    if (mapping.signature !== table.signature || mapping.fields.length !== table.headers.length
      || mapping.headerRow !== table.headerRow) {
      throw new BadRequestException('The source layout changed. Preview the file and approve the mapping again.');
    }
    const rows = table.rows.map((row) => projectMappedRow(row, mapping.fields));
    return this.persist(rows, actor, mapping);
  }

  async importCsv(
    buffer: Buffer,
    actor: ImportActor,
    filename = '',
    mapping?: ApprovedMapping,
  ): Promise<CsvImportSummary> {
    if (mapping) {
      return this.importMappedTable(await readFileTable(buffer, filename, mapping.headerRow), actor, mapping);
    }
    const isXlsx = filename.toLowerCase().endsWith('.xlsx');
    const { rows } = isXlsx
      ? await parseXlsxIdentityRows(buffer)
      : parseUtf8IdentityCsv(buffer);
    return this.persist(rows, actor);
  }

  private async persist(rows: ImportRow[], actor: ImportActor, mapping?: ApprovedMapping): Promise<CsvImportSummary> {
    const seenRefs = new Set<string>();
    const rejectedRows: CsvImportRowError[] = [];
    let acceptedCount = 0;

    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');

      for (const parsed of rows) {
        const rawRef = (parsed.values.external_ref ?? '').trim();
        if (parsed.error) {
          rejectedRows.push({ row: parsed.rowNumber, externalRef: rawRef || undefined, code: 'VALIDATION_ERROR', reason: parsed.error });
          continue;
        }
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

          if (parsed.mappedNames) {
            for (const [index, name] of parsed.mappedNames.entries()) {
              const isPrimary = index === 0;
              const transliteration = !isPrimary && !name.alternative && name.script === 'latin'
                && parsed.mappedNames[0].script === 'khmer';
              await client.query(
                `INSERT INTO identity_names (
                   identity_record_id, script, name_type, full_name, normalized_full_name,
                   given_name, family_name, romanization_source, is_primary
                 ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
                [recordId, name.script, isPrimary ? 'primary' : transliteration ? 'transliteration' : 'alias',
                  name.original, name.normalized, name.given ?? null, name.family ?? null,
                  transliteration ? 'user_input' : null, isPrimary],
              );
            }
          } else if (item.khmerName && item.khmerNormalized) {
            await client.query(
              `INSERT INTO identity_names (
                 identity_record_id, script, name_type, full_name, normalized_full_name, is_primary
               ) VALUES ($1, 'khmer', 'primary', $2, $3, true)`,
              [recordId, item.khmerName, item.khmerNormalized],
            );
          }

          if (!parsed.mappedNames && item.latinName && item.latinNormalized) {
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

      if (mapping?.templateName && acceptedCount > 0) {
        await client.query(
          `INSERT INTO import_mapping_templates (organization_id, signature, name, fields)
           VALUES ($1, $2, $3, $4::jsonb)
           ON CONFLICT (organization_id, signature, name) DO UPDATE SET fields = EXCLUDED.fields`,
          [actor.organizationId, mapping.signature, mapping.templateName, JSON.stringify(mapping.fields)],
        );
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
