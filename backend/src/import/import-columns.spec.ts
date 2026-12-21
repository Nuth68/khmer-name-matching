import ExcelJS from 'exceljs';
import type { Pool } from 'pg';
import { describe, expect, it, vi } from 'vitest';
import type { NlpService } from '../nlp/nlp.service.js';
import {
  readApprovedMapping,
  readDatabaseTable,
  readFileTable,
  sampleColumns,
} from './import-columns.js';
import { ImportService } from './import.service.js';
import { projectMappedRow } from './mapped-names.js';

describe('positional import mappings', () => {
  it('preserves duplicate and missing labels, quoted CSV, and physical row numbers', async () => {
    const file = Buffer.from('Nom,,Nom\r\n"Léa Dubois","Note\r\nlongue","សុខ ដារ៉ា"\r\n');
    const table = await readFileTable(file, 'source.csv');
    expect(table.headers).toEqual(['Nom', '', 'Nom']);
    expect(table.rows).toEqual([{ rowNumber: 2, cells: ['Léa Dubois', 'Note\nlongue', 'សុខ ដារ៉ា'] }]);
    expect(sampleColumns(table).map(({ samples }) => samples)).toEqual([
      ['Léa Dubois'], ['Note\nlongue'], ['សុខ ដារ៉ា'],
    ]);
    expect((await readFileTable(file, 'source.csv', 0)).rows).toHaveLength(2);
  });

  it('detects an Excel header below a title and keeps columns by position', async () => {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('People');
    sheet.mergeCells('A1:C1');
    sheet.getCell('A1').value = 'Registration';
    sheet.getCell('C4').value = 'khmer_name';
    sheet.getCell('C6').value = 'ហេង វណ្ណា';
    const table = await readFileTable(Buffer.from(await workbook.xlsx.writeBuffer()), 'source.xlsx');

    expect(table.headerRow).toBe(4);
    expect(table.headers).toEqual(['', '', 'khmer_name']);
    expect(sampleColumns(table)[2].samples).toEqual(['ហេង វណ្ណា']);
    expect(table.rows[0].rowNumber).toBe(6);
  });

  it('allows samples of database export fields without inventing a name mapping', async () => {
    const table = readDatabaseTable(['Code', 'Désignation', 'Désignation'], [
      ['A-1', 'Aline Rémy', 'Paris'], ['A-2', 'ចាន់ សុភា', 'Lyon'],
    ]);
    const pool = { query: vi.fn().mockResolvedValue({ rows: [] }) } as unknown as Pool;
    const nlp = {
      detectImportColumns: vi.fn().mockRejectedValue(new Error('unavailable')),
    } as unknown as NlpService;
    const preview = await new ImportService(pool, nlp).preview(table, 'org-one');

    expect(preview.model).toBeNull();
    expect(preview.columns.map(({ assignedField }) => assignedField)).toEqual(['external_ref', 'ignore', 'ignore']);
    expect(pool.query).toHaveBeenCalledWith(expect.stringContaining('organization_id = $1'), ['org-one', table.signature]);
  });

  it('rejects missing name mappings, duplicated metadata destinations, and stale source layouts', () => {
    const table = readDatabaseTable(['a', 'b', 'c'], [['value', 'x', 'y']]);
    const base = { signature: table.signature, headerRow: 1 };
    expect(() => readApprovedMapping({ ...base, fields: ['ignore'] })).toThrow('name field');
    expect(() => readApprovedMapping({ ...base, fields: ['name', 'gender', 'gender'] })).toThrow('one column');
    const mapping = readApprovedMapping({ ...base, fields: ['name', 'ignore', 'ignore'] });
    const service = new ImportService({} as Pool, {} as NlpService);
    expect(() => service.importMappedTable({ ...table, signature: 'changed' }, { id: 'actor', organizationId: 'org' }, mapping))
      .toThrow('source layout changed');
  });

  it('projects combined or alternating scripts and preserves the source order of name parts', () => {
    const mixed = projectMappedRow({ rowNumber: 4, cells: ['សុខ ដារ៉ា (Dará Sok)', 'Élie'] }, ['name', 'alternative_name']);
    expect(mixed.mappedNames).toEqual([
      expect.objectContaining({ script: 'khmer', original: 'សុខ ដារ៉ា' }),
      expect.objectContaining({ script: 'latin', original: 'Dará Sok', normalized: 'dará sok' }),
      expect.objectContaining({ script: 'mixed', original: 'សុខ ដារ៉ា (Dará Sok)', alternative: true }),
      expect.objectContaining({ script: 'latin', original: 'Élie', alternative: true }),
    ]);
    expect(projectMappedRow({ rowNumber: 5, cells: ['ឃុន ធារី'] }, ['latin_name']).mappedNames[0].script).toBe('khmer');
    const split = projectMappedRow({ rowNumber: 6, cells: ['Lévy', 'Anaïs'] }, ['last_name', 'first_name']);
    expect(split.mappedNames[0]).toMatchObject({ original: 'Lévy Anaïs', given: 'Anaïs', family: 'Lévy' });
  });
});
