export const MAX_CSV_BYTES = 50 * 1024 * 1024;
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
  canonicalValues: Record<string, string>;
};

export type CsvClientValidationResult =
  | {
      ok: true;
      headers: string[];
      totalRows: number;
      rows: CsvPreviewRow[];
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
  "ឈ្មោះខ្មែរ",
  "ឈ្មោះជាខ្មែរ",
  "ឈ្មោះឡាតាំង",
  "ឈ្មោះជាឡាតាំង",
  "ឈ្មោះជាអង់គ្លេស",
  "គោត្តនាម",
  "នាម",
]);

function isNameHeader(rawHeader: string): boolean {
  const key = rawHeader
    .normalize("NFC")
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");
  return NAME_HEADER_ALIASES.has(key) || NAME_HEADER_ALIASES.has(key.replace(/_/g, ""));
}

const KHMER_NAME_HEADERS = new Set([
  "khmer_name",
  "khmername",
  "name_kh",
  "namekh",
  "kh_name",
  "khname",
  "khmer",
  "full_name_kh",
  "fullnamekh",
  "ឈ្មោះ",
  "ឈ្មោះខ្មែរ",
  "ឈ្មោះជាខ្មែរ",
  "គោត្តនាម",
  "នាម",
]);
const LATIN_NAME_HEADERS = new Set([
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
  "ឈ្មោះឡាតាំង",
  "ឈ្មោះជាឡាតាំង",
  "ឈ្មោះជាអង់គ្លេស",
]);
const EXTERNAL_REF_HEADERS = new Set([
  "external_ref",
  "externalref",
  "ref",
  "id",
  "record_id",
  "recordid",
  "student_id",
  "studentid",
  "អត្តលេខនិស្សិត",
  "patient_id",
  "patientid",
  "person_id",
  "personid",
  "code",
  "matricule",
  "n_etudiant",
  "no_etudiant",
]);

function canonicalizeHeader(rawHeader: string): string {
  const key = rawHeader
    .normalize("NFC")
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");
  const compact = key.replace(/_/g, "");

  if (EXTERNAL_REF_HEADERS.has(key) || EXTERNAL_REF_HEADERS.has(compact)) return "external_ref";
  if (KHMER_NAME_HEADERS.has(key) || KHMER_NAME_HEADERS.has(compact)) return "khmer_name";
  if (LATIN_NAME_HEADERS.has(key) || LATIN_NAME_HEADERS.has(compact)) return "latin_name";
  if (
    [
      "date_of_birth",
      "dateofbirth",
      "date_of_brith",
      "dateofbrith",
      "dob",
      "birth_date",
      "birthdate",
      "ថ្ងៃខែឆ្នាំកំណើត",
      "date_de_naissance",
      "datedenaissance",
      "naissance",
    ].includes(key)
  ) {
    return "date_of_birth";
  }
  if (["gender", "sex", "sexe", "ភេទ"].includes(key)) return "gender";
  if (["first_name", "firstname", "given_name", "givenname"].includes(key)) return "first_name";
  if (["last_name", "lastname", "family_name", "familyname", "surname"].includes(key)) return "last_name";
  if (key === "name" || NAME_HEADER_ALIASES.has(key) || NAME_HEADER_ALIASES.has(compact)) return "name";
  return key;
}

function createCsvPreviewRow(
  headers: string[],
  cells: string[],
  rowNumber: number,
): CsvPreviewRow {
  const values: Record<string, string> = {};
  const canonicalValues: Record<string, string> = {};
  headers.forEach((header, index) => {
    const value = (cells[index] ?? "").trim();
    if (header) values[header] = value;
    const canonicalHeader = canonicalizeHeader(header);
    if (canonicalHeader && (!(canonicalHeader in canonicalValues) || !canonicalValues[canonicalHeader])) {
      canonicalValues[canonicalHeader] = value;
    }
  });

  const genericName = canonicalValues.name ?? "";
  if (genericName) {
    if (/\p{Script=Khmer}/u.test(genericName)) {
      canonicalValues.khmer_name ||= genericName;
    } else {
      canonicalValues.latin_name ||= genericName;
    }
  }
  const combinedName = [canonicalValues.first_name, canonicalValues.last_name]
    .filter(Boolean)
    .join(" ");
  if (combinedName) {
    if (/\p{Script=Khmer}/u.test(combinedName)) {
      canonicalValues.khmer_name ||= combinedName;
    } else {
      canonicalValues.latin_name ||= combinedName;
    }
  }

  return { rowNumber, values, canonicalValues };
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
      if (workbook.SheetNames.length === 0) {
        return { ok: false, error: "Excel workbook contains no worksheets." };
      }

      const formatCell = (val: unknown): string => {
        if (val === null || val === undefined) return "";
        if (val instanceof Date) {
          if (Number.isNaN(val.getTime())) return "";
          const y = String(val.getFullYear()).padStart(4, "0");
          const m = String(val.getMonth() + 1).padStart(2, "0");
          const d = String(val.getDate()).padStart(2, "0");
          return `${y}-${m}-${d}`;
        }
        return String(val).trim();
      };

      let foundNameHeader = false;
      for (const sheetName of workbook.SheetNames) {
        const matrix = XLSX.utils.sheet_to_json<unknown[]>(workbook.Sheets[sheetName], {
          header: 1,
          defval: "",
          blankrows: true,
        });
        const maxScan = Math.min(matrix.length, 10);
        let headerIdx = -1;
        for (let i = 0; i < maxScan; i += 1) {
          const candidate = (matrix[i] ?? []).map(formatCell);
          if (candidate.some(isNameHeader)) {
            headerIdx = i;
            foundNameHeader = true;
            break;
          }
        }
        if (headerIdx === -1) continue;

        const headerCells = (matrix[headerIdx] ?? []).map(formatCell);
        const headers = headerCells.filter(Boolean);
        const rawDataRows = matrix
          .map((row, index) => ({ row, index }))
          .filter(
            ({ row, index }) =>
              index > headerIdx && row.some((cell) => formatCell(cell) !== ""),
          );
        if (rawDataRows.length === 0) continue;

        const rows = rawDataRows.map(({ row, index }) =>
          createCsvPreviewRow(
            headerCells,
            row.map(formatCell),
            index + 1,
          ),
        );

        return {
          ok: true,
          headers,
          totalRows: rawDataRows.length,
          rows,
          previewRows: rows.slice(0, 5),
          warnings: [],
        };
      }

      return {
        ok: false,
        error: foundNameHeader
          ? "Excel sheet must include at least one student data row below the headers."
          : "Excel sheet must include at least one name column (e.g. ឈ្មោះជាខ្មែរ, ឈ្មោះជាឡាតាំង, name, khmer_name, or latin_name).",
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
      error: "CSV must include at least one name column (e.g. ឈ្មោះជាខ្មែរ, ឈ្មោះជាឡាតាំង, name, khmer_name, or latin_name).",
    };
  }

  const dataLines = rawLines.slice(1);

  const warnings: string[] = [];
  const rows: CsvPreviewRow[] = dataLines.map((line, index) => {
    const cols = parseCsvLine(line);
    if (cols.length !== headers.length) {
      warnings.push(`Row ${index + 2} has ${cols.length} column(s); expected ${headers.length}.`);
    }
    return createCsvPreviewRow(headers, cols, index + 2);
  });

  return {
    ok: true,
    headers,
    totalRows: dataLines.length,
    rows,
    previewRows: rows.slice(0, 5),
    warnings,
  };
}
