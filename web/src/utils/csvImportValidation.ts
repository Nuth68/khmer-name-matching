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

export async function validateCsvFileClient(file: File): Promise<CsvClientValidationResult> {
  const lowerName = file.name.toLowerCase();
  if (!lowerName.endsWith(".csv")) {
    return {
      ok: false,
      error: "Only .csv files are supported for identity import.",
    };
  }

  if (file.size === 0) {
    return {
      ok: false,
      error: "The selected CSV file is empty.",
    };
  }

  if (file.size > MAX_CSV_BYTES) {
    return {
      ok: false,
      error: `File exceeds the ${(MAX_CSV_BYTES / (1024 * 1024)).toFixed(0)} MB limit.`,
    };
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
  const missingRequired = REQUIRED_CSV_COLUMNS.filter((col) => !headers.includes(col));
  if (missingRequired.length > 0) {
    return {
      ok: false,
      error: `Missing required CSV column(s): ${missingRequired.join(", ")}.`,
    };
  }

  const unknownColumns = headers.filter(
    (h) => !ALLOWED_CSV_COLUMNS.includes(h as (typeof ALLOWED_CSV_COLUMNS)[number]),
  );
  if (unknownColumns.length > 0) {
    return {
      ok: false,
      error: `Unsupported CSV column(s): ${unknownColumns.join(", ")}.`,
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
