import { BadRequestException, PayloadTooLargeException } from '@nestjs/common';

const MAX_CSV_MB = 50;
export const MAX_CSV_BYTES = MAX_CSV_MB * 1024 * 1024;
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
  'អត្តលេខនិស្សិត': 'external_ref',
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
  prenom: 'first_name',
  prenoms: 'first_name',
  'prénom': 'first_name',
  'prénoms': 'first_name',
  last_name: 'last_name',
  lastname: 'last_name',
  family_name: 'last_name',
  familyname: 'last_name',
  surname: 'last_name',
  nom: 'last_name',
  noms: 'name',
  nom_et_prenom: 'name',
  nometprenom: 'name',
  'nom_et_prénom': 'name',
  nom_complet: 'name',
  nomcomplet: 'name',
  'ឈ្មោះ': 'khmer_name',
  'ឈ្មោះខ្មែរ': 'khmer_name',
  'ឈ្មោះជាខ្មែរ': 'khmer_name',
  'ឈ្មោះឡាតាំង': 'latin_name',
  'ឈ្មោះជាឡាតាំង': 'latin_name',
  'ឈ្មោះជាអង់គ្លេស': 'latin_name',
  'គោត្តនាម_និងនាម': 'khmer_name',
  'គោត្តនាម': 'khmer_name',
  'នាម': 'khmer_name',

  matricule: 'external_ref',
  n_etudiant: 'external_ref',
  no_etudiant: 'external_ref',

  date_of_birth: 'date_of_birth',
  dateofbirth: 'date_of_birth',
  date_of_brith: 'date_of_birth',
  dateofbrith: 'date_of_birth',
  dob: 'date_of_birth',
  birth_date: 'date_of_birth',
  birthdate: 'date_of_birth',
  'ថ្ងៃខែឆ្នាំកំណើត': 'date_of_birth',
  date_de_naissance: 'date_of_birth',
  datedenaissance: 'date_of_birth',
  naissance: 'date_of_birth',

  gender: 'gender',
  sex: 'gender',
  sexe: 'gender',
  'ភេទ': 'gender',
};

export function canonicalizeCsvHeader(rawHeader: string): string {
  const key = rawHeader
    .normalize('NFC')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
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
    throw new PayloadTooLargeException(`Uploaded CSV exceeds the ${MAX_CSV_MB} MB file-size limit.`);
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
      message: 'CSV must contain at least one name column (e.g. ឈ្មោះជាខ្មែរ, ឈ្មោះជាឡាតាំង, name, khmer_name, or latin_name).',
      details: [{ field: 'name', message: 'A name column is required.' }],
    });
  }

  const dataLines = lines.slice(1);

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

function cellValueToString(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? '' : value.toISOString().slice(0, 10);
  }
  if (typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    if (typeof obj.text === 'string') return obj.text.trim();
    if (Array.isArray(obj.richText)) {
      return obj.richText
        .map((part) => (part && typeof part === 'object' && 'text' in part ? String((part as { text: unknown }).text ?? '') : ''))
        .join('')
        .trim();
    }
    if ('result' in obj && obj.result !== undefined && obj.result !== null) {
      return cellValueToString(obj.result);
    }
  }
  return String(value).trim();
}

export async function parseXlsxIdentityRows(buffer: Buffer): Promise<{
  headers: string[];
  rows: ParsedCsvRow[];
}> {
  if (!buffer || buffer.length === 0) {
    throw new BadRequestException({ message: 'Uploaded XLSX file is empty.', details: [] });
  }
  if (buffer.length > MAX_CSV_BYTES) {
    throw new PayloadTooLargeException(`Uploaded XLSX exceeds the ${MAX_CSV_MB} MB file-size limit.`);
  }

  const ExcelJS = await import('exceljs');
  const workbook = new ExcelJS.default.Workbook();
  try {
    await workbook.xlsx.load(buffer as unknown as Parameters<typeof workbook.xlsx.load>[0]);
  } catch {
    throw new BadRequestException({
      message: 'Uploaded file is not a valid .xlsx Excel workbook.',
      details: [],
    });
  }

  if (workbook.worksheets.length === 0) {
    throw new BadRequestException({
      message: 'XLSX workbook contains no worksheets.',
      details: [],
    });
  }

  // Scan each worksheet's first 10 rows (handles cover sheets and title banners).
  const NAME_KEYS = new Set(['khmer_name', 'latin_name', 'name', 'first_name', 'last_name']);
  let foundNameHeader = false;
  for (const sheet of workbook.worksheets) {
    let headerRowIndex = -1;
    let headers: string[] = [];
    const maxHeaderScan = Math.min(sheet.rowCount, 10);
    for (let r = 1; r <= maxHeaderScan; r += 1) {
      const candidateRow = sheet.getRow(r);
      const rawHeaders: string[] = [];
      candidateRow.eachCell({ includeEmpty: false }, (cell, colNumber) => {
        rawHeaders[colNumber - 1] = cellValueToString(cell.value);
      });
      const canonical = rawHeaders.map((h) => canonicalizeCsvHeader(h ?? ''));
      if (canonical.some((h) => NAME_KEYS.has(h))) {
        headerRowIndex = r;
        headers = canonical;
        foundNameHeader = true;
        break;
      }
    }
    if (headerRowIndex === -1) continue;

    const rows: ParsedCsvRow[] = [];
    for (let r = headerRowIndex + 1; r <= sheet.rowCount; r += 1) {
      const row = sheet.getRow(r);
      const values: Record<string, string> = {};
      let hasAnyValue = false;
      headers.forEach((h, idx) => {
        if (!h) return;
        const val = cellValueToString(row.getCell(idx + 1).value);
        if (val) hasAnyValue = true;
        if (!(h in values) || (!values[h] && val)) {
          values[h] = val;
        }
      });
      if (!hasAnyValue) continue;
      rows.push({ rowNumber: r, values });
    }
    if (rows.length > 0) return { headers, rows };
  }

  throw new BadRequestException({
    message: foundNameHeader
      ? 'XLSX must contain at least one student data row below the headers.'
      : 'XLSX must contain at least one name column (e.g. ឈ្មោះជាខ្មែរ, ឈ្មោះជាឡាតាំង, name, khmer_name, or latin_name).',
    details: foundNameHeader ? [] : [{ field: 'name', message: 'A name column is required.' }],
  });
}
