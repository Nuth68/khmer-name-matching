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

const HEADER_ALIASES: Record<string, string> = {
  external_ref: 'external_ref',
  externalref: 'external_ref',
  ref: 'external_ref',
  id: 'external_ref',
  record_id: 'external_ref',
  recordid: 'external_ref',
  student_id: 'external_ref',
  studentid: 'external_ref',
  patient_id: 'external_ref',
  patientid: 'external_ref',
  person_id: 'external_ref',
  personid: 'external_ref',
  code: 'external_ref',

  khmer_name: 'khmer_name',
  khmername: 'khmer_name',
  name_kh: 'khmer_name',
  namekh: 'khmer_name',
  kh_name: 'khmer_name',
  khname: 'khmer_name',
  khmer: 'khmer_name',
  full_name_kh: 'khmer_name',
  fullnamekh: 'khmer_name',

  latin_name: 'latin_name',
  latinname: 'latin_name',
  name_en: 'latin_name',
  nameen: 'latin_name',
  en_name: 'latin_name',
  enname: 'latin_name',
  english_name: 'latin_name',
  englishname: 'latin_name',
  roman_name: 'latin_name',
  romanname: 'latin_name',
  full_name_en: 'latin_name',
  fullnameen: 'latin_name',

  name: 'name',
  full_name: 'name',
  fullname: 'name',
  student_name: 'name',
  studentname: 'name',
  patient_name: 'name',
  patientname: 'name',
  person_name: 'name',
  personname: 'name',
  applicant_name: 'name',
  applicantname: 'name',

  first_name: 'first_name',
  firstname: 'first_name',
  given_name: 'first_name',
  givenname: 'first_name',
  last_name: 'last_name',
  lastname: 'last_name',
  family_name: 'last_name',
  familyname: 'last_name',
  surname: 'last_name',

  date_of_birth: 'date_of_birth',
  dateofbirth: 'date_of_birth',
  dob: 'date_of_birth',
  birth_date: 'date_of_birth',
  birthdate: 'date_of_birth',

  gender: 'gender',
  sex: 'gender',
};

export function canonicalizeCsvHeader(rawHeader: string): string {
  const key = rawHeader
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');
  return HEADER_ALIASES[key] ?? HEADER_ALIASES[key.replace(/_/g, '')] ?? key;
}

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

  const rawHeaders = parseCsvLine(lines[0]).map((h) => h.trim());
  const headers = rawHeaders.map(canonicalizeCsvHeader);
  const hasNameColumn = headers.some((h) =>
    ['khmer_name', 'latin_name', 'name', 'first_name', 'last_name'].includes(h),
  );
  if (!hasNameColumn) {
    throw new BadRequestException({
      message: 'CSV must contain at least one name column (e.g. name, full_name, khmer_name, or latin_name).',
      details: [{ field: 'name', message: 'A name column is required.' }],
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
      const val = (cols[colIdx] ?? '').trim();
      if (!(h in values) || (!values[h] && val)) {
        values[h] = val;
      }
    });
    return {
      rowNumber: index + 2,
      values,
    };
  });

  return { headers, rows };
}
