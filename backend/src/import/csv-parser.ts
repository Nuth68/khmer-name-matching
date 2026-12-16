import { BadRequestException, PayloadTooLargeException } from '@nestjs/common';

export const MAX_CSV_BYTES = 1_048_576; // 1 MB
export const MAX_CSV_ROWS = 500;
export const REQUIRED_CSV_COLUMNS = ['external_ref', 'khmer_name'] as const;
export const ALLOWED_CSV_COLUMNS = [
  'external_ref',
  'khmer_name',
  'latin_name',
  'date_of_birth',
  'gender',
] as const;

export interface ParsedCsvRow {
  rowNumber: number;
  values: Record<string, string>;
}

export function parseCsvLine(line: string): string[] {
  const fields: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      fields.push(current);
      current = '';
    } else {
      current += ch;
    }
  }

  if (inQuotes) {
    throw new BadRequestException({
      message: 'Malformed CSV: unclosed quoted field.',
      details: [],
    });
  }

  fields.push(current);
  return fields;
}

export function parseUtf8IdentityCsv(buffer: Buffer): {
  headers: string[];
  rows: ParsedCsvRow[];
} {
  if (!buffer || buffer.length === 0) {
    throw new BadRequestException({ message: 'Uploaded CSV file is empty.', details: [] });
  }
  if (buffer.length > MAX_CSV_BYTES) {
    throw new PayloadTooLargeException('Uploaded CSV exceeds the 1 MB file-size limit.');
  }
  if (buffer.includes(0)) {
    throw new BadRequestException({ message: 'CSV file contains invalid NUL bytes.', details: [] });
  }

  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(buffer);
  } catch {
    throw new BadRequestException({
      message: 'CSV file must be valid UTF-8 encoded text.',
      details: [],
    });
  }

  const normalized = text.replace(/^\uFEFF/, '');
  const lines = normalized
    .split(/\r?\n/)
    .map((line) => line.trimEnd())
    .filter((line) => line.length > 0);

  if (lines.length < 2) {
    throw new BadRequestException({
      message: 'CSV must contain a header row and at least one data row.',
      details: [],
    });
  }

  const headers = parseCsvLine(lines[0]).map((h) => h.trim());
  const missing = REQUIRED_CSV_COLUMNS.filter((col) => !headers.includes(col));
  if (missing.length > 0) {
    throw new BadRequestException({
      message: `Missing required CSV column(s): ${missing.join(', ')}.`,
      details: missing.map((field) => ({ field, message: 'Required CSV column is missing.' })),
    });
  }

  const unknown = headers.filter(
    (h) => !ALLOWED_CSV_COLUMNS.includes(h as (typeof ALLOWED_CSV_COLUMNS)[number]),
  );
  if (unknown.length > 0) {
    throw new BadRequestException({
      message: `Unsupported CSV column(s): ${unknown.join(', ')}.`,
      details: unknown.map((field) => ({ field, message: 'Column is not allowed.' })),
    });
  }

  const dataLines = lines.slice(1);
  if (dataLines.length > MAX_CSV_ROWS) {
    throw new BadRequestException({
      message: `CSV contains ${dataLines.length} rows, exceeding the ${MAX_CSV_ROWS}-row limit.`,
      details: [],
    });
  }

  const rows: ParsedCsvRow[] = dataLines.map((line, index) => {
    const cols = parseCsvLine(line);
    const values: Record<string, string> = {};
    headers.forEach((h, colIdx) => {
      values[h] = (cols[colIdx] ?? '').trim();
    });
    return {
      rowNumber: index + 2,
      values,
    };
  });

  return { headers, rows };
}
