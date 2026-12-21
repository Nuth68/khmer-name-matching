import { createHash } from 'node:crypto';
import { BadRequestException, PayloadTooLargeException } from '@nestjs/common';
import {
  MAX_CSV_BYTES,
  canonicalizeCsvHeader,
  cellValueToString,
  readIdentityWorksheet,
} from './csv-parser.js';

export const IMPORT_FIELDS = [
  'ignore', 'name', 'khmer_name', 'latin_name', 'first_name', 'last_name',
  'alternative_name', 'external_ref', 'date_of_birth', 'gender',
] as const;
export type ImportField = typeof IMPORT_FIELDS[number];
export const NAME_FIELDS: ReadonlySet<string> = new Set(IMPORT_FIELDS.slice(1, 7));
const FIELDS: ReadonlySet<string> = new Set(IMPORT_FIELDS);
const MAX_COLUMNS = 128;

export type SheetRow = { rowNumber: number; cells: string[] };
export type ImportTable = { headerRow: number; headers: string[]; rows: SheetRow[]; signature: string };
export type ColumnSample = { index: number; header: string; samples: string[] };
export type ApprovedMapping = { headerRow: number; signature: string; fields: ImportField[]; templateName?: string };

function invalid(message: string): never {
  throw new BadRequestException(message);
}

export function readApprovedMapping(value: unknown): ApprovedMapping {
  let data: unknown = value;
  if (typeof value === 'string') {
    try { data = JSON.parse(value); } catch { invalid('Invalid column mapping JSON.'); }
  }
  if (typeof data !== 'object' || data === null) invalid('An approved column mapping is required.');
  const { headerRow, signature, fields, templateName } = data as Partial<ApprovedMapping>;
  if (typeof headerRow !== 'number' || !Number.isSafeInteger(headerRow) || headerRow < 0
    || typeof signature !== 'string' || !/^[a-f0-9]{64}$/.test(signature)
    || !Array.isArray(fields) || fields.length > MAX_COLUMNS
    || !fields.every((field) => FIELDS.has(field))
    || !fields.some((field) => NAME_FIELDS.has(field))) {
    invalid('Choose at least one valid name field and review the column mapping.');
  }
  if (templateName !== undefined && (typeof templateName !== 'string'
    || !templateName.trim() || templateName.trim().length > 80)) {
    invalid('Template names must contain 1 to 80 characters.');
  }
  for (const field of ['external_ref', 'date_of_birth', 'gender']) {
    if (fields.filter((item) => item === field).length > 1) invalid(`Map only one column to ${field}.`);
  }
  return { headerRow, signature, fields, templateName: templateName?.trim() };
}

function parseCsvTable(buffer: Buffer): SheetRow[] {
  if (buffer.includes(0)) invalid('CSV file contains invalid NUL bytes.');
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(buffer);
  } catch {
    return invalid('CSV file must be valid UTF-8 encoded text.');
  }

  const rows: SheetRow[] = [];
  let cells: string[] = [];
  let field = '';
  let quoted = false;
  let line = 1;
  let rowNumber = 1;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (char === '"' && quoted && text[i + 1] === '"') {
      field += '"';
      i += 1;
    } else if (char === '"' && (quoted || field.length === 0)) {
      quoted = !quoted;
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[i + 1] === '\n') i += 1;
      if (quoted) {
        field += '\n';
      } else {
        cells.push(field);
        rows.push({ rowNumber, cells });
        field = '';
        cells = [];
        rowNumber = line + 1;
      }
      line += 1;
    } else if (char === ',' && !quoted) {
      cells.push(field);
      field = '';
    } else {
      field += char;
    }
  }
  if (quoted) invalid('Malformed CSV: unclosed quoted field.');
  cells.push(field);
  rows.push({ rowNumber, cells });
  return rows;
}

async function readFileRows(buffer: Buffer, filename: string): Promise<SheetRow[]> {
  if (!buffer.length) invalid('The selected file is empty.');
  if (buffer.length > MAX_CSV_BYTES) throw new PayloadTooLargeException('The file exceeds the 50 MB limit.');
  if (filename.toLowerCase().endsWith('.csv')) return parseCsvTable(buffer);
  if (!filename.toLowerCase().endsWith('.xlsx')) invalid('Only CSV and XLSX files are supported.');

  const sheet = await readIdentityWorksheet(buffer);
  if (!sheet) invalid('The workbook contains no worksheets.');
  const rows: SheetRow[] = [];
  sheet.eachRow((row, rowNumber) => {
    const cells: string[] = [];
    row.eachCell((cell, col) => {
      // ExcelJS exposes merged-cell values through every merged position.
      if (cell.isMerged && cell.master.address !== cell.address) return;
      cells[col - 1] = cellValueToString(cell.value);
    });
    rows.push({ rowNumber, cells });
  });
  return rows;
}

function tableFromRows(rows: SheetRow[], headerRow: number): ImportTable {
  const header = headerRow === 0 ? [] : rows.find((row) => row.rowNumber === headerRow)?.cells;
  if (!header) invalid('Choose a header row that exists in the file.');
  const data = rows.filter((row) => row.rowNumber > headerRow && row.cells.some((cell) => cell.trim() !== ''));
  if (!data.length) invalid('The source must contain at least one data row.');
  let width = header.length;
  for (const row of data) width = Math.max(width, row.cells.length);
  if (width > MAX_COLUMNS) invalid(`The source has more than ${MAX_COLUMNS} columns.`);

  const headers = Array.from({ length: width }, (_, index) => (header[index] ?? '').trim());
  const signature = createHash('sha256')
    .update(JSON.stringify([headerRow > 0, ...headers.map((cell) => cell.normalize('NFC').toLowerCase())]))
    .digest('hex');
  return { headerRow, headers, rows: data, signature };
}

export async function readFileTable(buffer: Buffer, filename: string, requestedHeaderRow?: number) {
  const rows = (await readFileRows(buffer, filename)).filter((row) => row.cells.some((cell) => cell.trim() !== ''));
  const knownHeader = rows.find((row) => row.rowNumber <= 10 && row.cells.some((cell) =>
    NAME_FIELDS.has(canonicalizeCsvHeader(cell)),
  ));
  const first = rows[0];
  const firstLooksLikeData = first?.cells.some((cell) =>
    /^(?:\d{4}-\d{2}-\d{2}|\d+|[a-z]+[-_]\d+|[^\s@]+@[^\s@]+)$/iu.test(cell.trim()));
  return tableFromRows(rows, requestedHeaderRow ?? knownHeader?.rowNumber ?? (firstLooksLikeData ? 0 : first?.rowNumber ?? 0));
}

export function readDatabaseTable(headers: unknown, records: unknown): ImportTable {
  if (!Array.isArray(headers) || headers.length < 1 || headers.length > MAX_COLUMNS
    || !headers.every((header) => typeof header === 'string')
    || !Array.isArray(records) || records.length > 2000) {
    invalid('Provide database column labels and up to 2,000 positional records.');
  }
  const rows: SheetRow[] = [{ rowNumber: 1, cells: headers }];
  records.forEach((record, index) => {
    if (!Array.isArray(record) || record.length !== headers.length) invalid('Database records must match the column count.');
    const cells = record.map((value) => {
      if (value === null) return '';
      if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') return String(value);
      return invalid('Database cells must be JSON scalars.');
    });
    rows.push({ rowNumber: index + 2, cells });
  });
  return tableFromRows(rows, 1);
}

export function sampleColumns(table: ImportTable): ColumnSample[] {
  const samples = table.headers.map(() => new Set<string>());
  // A fixed set of evenly spaced rows gives different sections of a file a
  // chance to contribute, with a pass for sparse columns when needed.
  const count = Math.min(table.rows.length, 64);
  const add = (row: SheetRow, limit: number) => {
    row.cells.forEach((cell, index) => {
      if (samples[index].size >= limit) return;
      const sample = cell.trim();
      if (sample) samples[index].add(Array.from(sample).slice(0, 180).join(''));
    });
  };
  for (let i = 0; i < count; i += 1) {
    add(table.rows[Math.floor(i * (table.rows.length - 1) / Math.max(1, count - 1))], 8);
  }
  let emptyColumns = samples.filter((values) => values.size === 0).length;
  for (const row of table.rows) {
    if (!emptyColumns) break;
    row.cells.forEach((cell, index) => {
      if (samples[index].size === 0 && cell.trim()) {
        samples[index].add(Array.from(cell.trim()).slice(0, 180).join(''));
        emptyColumns -= 1;
      }
    });
  }
  return table.headers.map((header, index) => ({
    index, header: Array.from(header).slice(0, 180).join(''), samples: [...samples[index]],
  }));
}
