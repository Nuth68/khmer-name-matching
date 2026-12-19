export const MAX_CSV_BYTES = 1_048_576; // 1 MB
export const MAX_CSV_ROWS = 500;
export const REQUIRED_CSV_COLUMNS = ["external_ref", "khmer_name"] as const;
export const ALLOWED_CSV_COLUMNS = [
  "external_ref",
  "khmer_name",
  "latin_name",
  "date_of_birth",
  "gender",
] as const;

export type CsvPreviewRow = {
  rowNumber: number;
  values: Record<string, string>;
};

export type CsvClientValidationResult =
  | {
      ok: true;
      headers: string[];
      totalRows: number;
      previewRows: CsvPreviewRow[];
      warnings: string[];
    }
  | {
      ok: false;
      error: string;
    };

/**
 * Build a UTF-8 BOM CSV template using fictional Khmer/Latin records
 * matching the T332/T333 contract.
 */
export function buildCsvTemplateContent(): string {
  const lines = [
    ALLOWED_CSV_COLUMNS.join(","),
    "KID-DEMO-001,សុខ ដារ៉ា,Sok Dara,1992-05-14,male",
    "KID-DEMO-002,ចាន់ សុភា,Chan Sophea,1988-11-04,female",
  ];
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}

export function downloadCsvTemplate(filename = "k-id-identity-import-template.csv"): void {
  const content = buildCsvTemplateContent();
  const blob = new Blob([content], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

/**
 * Parse a single RFC-4180 CSV line supporting quoted values and escaped quotes.
 */
export function parseCsvLine(line: string): string[] {
  const fields: string[] = [];
  let current = "";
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
    } else if (ch === ",") {
      fields.push(current);
      current = "";
    } else {
      current += ch;
    }
  }
  fields.push(current);
  return fields;
}

const NAME_HEADER_ALIASES = new Set([
  "name",
  "full_name",
  "fullname",
  "student_name",
  "studentname",
  "patient_name",
  "patientname",
  "person_name",
  "personname",
  "applicant_name",
  "applicantname",
  "khmer_name",
  "khmername",
  "name_kh",
  "namekh",
  "kh_name",
  "khname",
  "khmer",
  "full_name_kh",
  "fullnamekh",
  "latin_name",
  "latinname",
  "name_en",
  "nameen",
  "en_name",
  "enname",
  "english_name",
  "englishname",
  "roman_name",
  "romanname",
  "full_name_en",
  "fullnameen",
  "first_name",
  "firstname",
  "given_name",
  "givenname",
  "last_name",
  "lastname",
  "family_name",
  "familyname",
  "surname",
  "nom",
  "noms",
  "prenom",
  "prenoms",
  "prénom",
  "prénoms",
  "nom_et_prenom",
  "nometprenom",
  "nom_complet",
  "nomcomplet",
  "ឈ្មោះ",
  "គោត្តនាម",
  "នាម",
]);

function isNameHeader(rawHeader: string): boolean {
  const key = rawHeader.trim().toLowerCase().replace(/[\s-]+/g, "_");
  return NAME_HEADER_ALIASES.has(key) || NAME_HEADER_ALIASES.has(key.replace(/_/g, ""));
}

export async function validateCsvFileClient(file: File): Promise<CsvClientValidationResult> {
  const lowerName = file.name.toLowerCase();
  const isCsv = lowerName.endsWith(".csv");
  const isXlsx = lowerName.endsWith(".xlsx");
  if (!isCsv && !isXlsx) {
    return {
      ok: false,
      error: "Only .csv and .xlsx files are supported for identity import.",
    };
  }

  if (file.size === 0) {
    return {
      ok: false,
      error: "The selected file is empty.",
    };
  }

  if (file.size > MAX_CSV_BYTES) {
    return {
      ok: false,
      error: `File exceeds the ${(MAX_CSV_BYTES / (1024 * 1024)).toFixed(0)} MB limit.`,
    };
  }

  if (isXlsx) {
    try {
      const XLSX = await import("xlsx");
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: "array", cellDates: true });
      const sheetName = workbook.SheetNames[0];
      if (!sheetName) {
        return { ok: false, error: "Excel workbook contains no worksheets." };
      }
      const sheet = workbook.Sheets[sheetName];
      const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
        header: 1,
        defval: "",
        blankrows: false,
      });

      const formatCell = (val: unknown): string => {
        if (val === null || val === undefined) return "";
        if (val instanceof Date) {
          return Number.isNaN(val.getTime()) ? "" : val.toISOString().slice(0, 10);
        }
        return String(val).trim();
      };

      const maxScan = Math.min(matrix.length, 10);
      let headerIdx = -1;
      for (let i = 0; i < maxScan; i += 1) {
        const candidate = (matrix[i] ?? []).map(formatCell);
        if (candidate.some(isNameHeader)) {
          headerIdx = i;
          break;
        }
      }

      if (headerIdx === -1) {
        return {
          ok: false,
          error:
            "Excel sheet must include at least one name column (e.g. name, Noms, full_name, khmer_name, or latin_name).",
        };
      }

      const headers = (matrix[headerIdx] ?? []).map(formatCell).filter(Boolean);
      const rawDataRows = matrix.slice(headerIdx + 1).filter((r) => r.some((c) => formatCell(c) !== ""));
      if (rawDataRows.length === 0) {
        return {
          ok: false,
          error: "Excel sheet must include a header row and at least one data row.",
        };
      }
      if (rawDataRows.length > MAX_CSV_ROWS) {
        return {
          ok: false,
          error: `Excel sheet contains ${rawDataRows.length} rows, exceeding the ${MAX_CSV_ROWS}-row limit.`,
        };
      }

      const previewRows: CsvPreviewRow[] = rawDataRows.slice(0, 5).map((r, idx) => {
        const values: Record<string, string> = {};
        headers.forEach((h, colIdx) => {
          values[h] = formatCell(r[colIdx]);
        });
        return {
          rowNumber: headerIdx + idx + 2,
          values,
        };
      });

      return {
        ok: true,
        headers,
        totalRows: rawDataRows.length,
        previewRows,
        warnings: [],
      };
    } catch {
      return {
        ok: false,
        error: "Could not read Excel (.xlsx) workbook.",
      };
    }
  }

  let text: string;
  try {
    const buffer = await file.arrayBuffer();
    text = new TextDecoder("utf-8", { fatal: true }).decode(buffer);
  } catch {
    return {
      ok: false,
      error: "File must be valid UTF-8 encoded text (Khmer Unicode supported).",
    };
  }

  const normalizedText = text.replace(/^\uFEFF/, "");
  const rawLines = normalizedText
    .split(/\r?\n/)
    .map((l) => l.trimEnd())
    .filter((l) => l.length > 0);

  if (rawLines.length < 2) {
    return {
      ok: false,
      error: "CSV must include a header row and at least one identity data row.",
    };
  }

  const headers = parseCsvLine(rawLines[0]).map((h) => h.trim());
  const hasNameColumn = headers.some(isNameHeader);
  if (!hasNameColumn) {
    return {
      ok: false,
      error: "CSV must include at least one name column (e.g. name, full_name, khmer_name, or latin_name).",
    };
  }

  const dataLines = rawLines.slice(1);
  if (dataLines.length > MAX_CSV_ROWS) {
    return {
      ok: false,
      error: `CSV contains ${dataLines.length} rows, exceeding the ${MAX_CSV_ROWS}-row limit.`,
    };
  }

  const warnings: string[] = [];
  const previewRows: CsvPreviewRow[] = dataLines.slice(0, 5).map((line, index) => {
    const cols = parseCsvLine(line);
    if (cols.length !== headers.length) {
      warnings.push(`Row ${index + 2} has ${cols.length} column(s); expected ${headers.length}.`);
    }
    const values: Record<string, string> = {};
    headers.forEach((h, colIdx) => {
      values[h] = (cols[colIdx] ?? "").trim();
    });
    return {
      rowNumber: index + 2,
      values,
    };
  });

  return {
    ok: true,
    headers,
    totalRows: dataLines.length,
    previewRows,
    warnings,
  };
}
