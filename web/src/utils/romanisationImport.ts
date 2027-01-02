export const MAX_ROMANISATION_FILE_BYTES = 2 * 1024 * 1024;
export const MAX_ROMANISATION_ROWS = 500;

export interface ImportedNameRow {
  rowNumber: number;
  cells: string[];
}

export interface ParsedNameFile {
  fileName: string;
  columns: { index: number; label: string }[];
  selectedColumn: number;
  rows: ImportedNameRow[];
}

const KHMER = /\p{Script=Khmer}/u;
const LATIN = /\p{Script=Latin}/u;
const CONTROL_OR_MARKUP = /[<>\p{Cc}]/u;

function looksLikeNameHeader(value: string): boolean {
  const normalized = value.toLowerCase().replace(/[\s_-]+/gu, '');
  return ['name', 'fullname', 'khmername', 'namekhmer', 'khmerfullname', 'ឈ្មោះ', 'ឈ្មោះពេញ', 'ឈ្មោះខ្មែរ', 'ឈ្មោះជាខ្មែរ'].includes(normalized);
}

function cellString(value: unknown): string {
  if (value === null || value === undefined) return '';
  return String(value).normalize('NFC').trim();
}

export async function parseRomanisationFile(file: File): Promise<ParsedNameFile> {
  const lower = file.name.toLowerCase();
  if (!lower.endsWith('.csv') && !lower.endsWith('.xlsx')) {
    throw new Error('Choose a .csv or .xlsx file.');
  }
  if (file.size === 0) throw new Error('The selected file is empty.');
  if (file.size > MAX_ROMANISATION_FILE_BYTES) throw new Error('File must be 2 MB or smaller.');

  const XLSX = await import('xlsx');
  let workbook: ReturnType<typeof XLSX.read>;
  try {
    if (lower.endsWith('.csv')) {
      const text = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer());
      workbook = XLSX.read(text.replace(/^\uFEFF/u, ''), { type: 'string', raw: true });
    } else {
      workbook = XLSX.read(await file.arrayBuffer(), { type: 'array', raw: true });
    }
  } catch {
    throw new Error('Could not read the file. CSV must use UTF-8 text.');
  }

  const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
  if (!firstSheet) throw new Error('The workbook has no worksheet.');
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(firstSheet, {
    header: 1, defval: '', blankrows: true, raw: false,
  }).map(row => row.map(cellString));
  const firstNonempty = matrix.findIndex(row => row.some(Boolean));
  if (firstNonempty < 0) throw new Error('The file has no names.');

  const headerIndex = matrix.findIndex((row, index) =>
    index >= firstNonempty && index < firstNonempty + 10 && row.some(looksLikeNameHeader));
  const hasHeader = headerIndex >= 0;
  const start = hasHeader ? headerIndex + 1 : firstNonempty;
  const dataRows = matrix.slice(start)
    .map((cells, index) => ({ rowNumber: start + index + 1, cells }))
    .filter(row => row.cells.some(Boolean));
  if (!dataRows.length) throw new Error('The file has no names below its header.');
  if (dataRows.length > MAX_ROMANISATION_ROWS) {
    throw new Error(`Import at most ${MAX_ROMANISATION_ROWS} rows at a time.`);
  }

  const width = Math.max(...dataRows.map(row => row.cells.length), hasHeader ? matrix[headerIndex].length : 0);
  const columns = Array.from({ length: width }, (_, index) => ({
    index,
    label: hasHeader && matrix[headerIndex][index] ? matrix[headerIndex][index] : `Column ${index + 1}`,
  }));
  const selectedColumn = hasHeader
    ? Math.max(0, matrix[headerIndex].findIndex(looksLikeNameHeader))
    : 0;
  return { fileName: file.name, columns, selectedColumn, rows: dataRows };
}

export function validateKhmerName(raw: string): string | null {
  const name = raw.normalize('NFC').trim().replace(/\s+/gu, ' ');
  if (!name) return 'Khmer name is empty.';
  if (Array.from(name).length > 150) return 'Name exceeds 150 characters.';
  if (CONTROL_OR_MARKUP.test(name)) return 'Name contains markup or control characters.';
  if (!KHMER.test(name) || LATIN.test(name)) return 'Enter a Khmer-script name without Latin letters.';
  return null;
}

function csvCell(value: string): string {
  const safe = /^[=+@\-\t\r\n]/u.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/gu, '""')}"`;
}

export function romanisationResultsCsv(rows: {
  rowNumber: number;
  khmerName: string;
  latinNames: string[];
  method: string;
  error: string | null;
  status: 'ready' | 'converted' | 'error';
}[]): string {
  const lines = [['Source row', 'Khmer name', 'Latin suggestion', 'Other suggestions', 'Method', 'Status']
    .map(csvCell).join(',')];
  for (const row of rows) {
    lines.push([
      String(row.rowNumber), row.khmerName, row.latinNames[0] ?? '',
      row.latinNames.slice(1).join(' | '), row.method,
      row.error ?? (row.status === 'converted' ? 'Converted' : 'Ready'),
    ].map(csvCell).join(','));
  }
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}
