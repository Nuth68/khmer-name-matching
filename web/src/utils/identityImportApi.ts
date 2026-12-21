export type CsvImportRowError = {
  row: number;
  externalRef?: string;
  code: string;
  reason: string;
};

export type CsvImportSummary = {
  totalRows: number;
  acceptedCount: number;
  rejectedCount: number;
  rejectedRows: CsvImportRowError[];
};

export const IMPORT_FIELD_LABELS = {
  ignore: "Ignore column",
  name: "Full name (any script)",
  khmer_name: "Khmer name",
  latin_name: "Latin name",
  first_name: "Given name",
  last_name: "Family name",
  alternative_name: "Alternative name",
  external_ref: "External reference",
  date_of_birth: "Date of birth",
  gender: "Gender",
} as const;

export type ImportField = keyof typeof IMPORT_FIELD_LABELS;
export type ApprovedMapping = { headerRow: number; signature: string; fields: ImportField[]; templateName?: string };
export type ImportColumn = {
  index: number;
  header: string;
  samples: string[];
  assignedField: ImportField;
  suggestedField: ImportField | null;
  ai: {
    field: string;
    confidence: "high" | "review" | "low";
    script: "khmer" | "latin" | "mixed" | "unknown";
    explanation: string;
    predictions: Array<{ field: string; headerCosine: number | null; sampleCosine: number | null; score: number }>;
  } | null;
};
export type ImportPreview = {
  headerRow: number;
  signature: string;
  totalRows: number;
  model: string | null;
  columns: ImportColumn[];
  previewRows: Array<{ rowNumber: number; cells: string[] }>;
  templates: Array<{ name: string; fields: ImportField[] }>;
};

export function isDatabaseExport(file: File): boolean {
  return /\.json$/i.test(file.name);
}

async function readDatabaseExport(file: File): Promise<{ columns: unknown[]; rows: unknown[] }> {
  if (file.size > 95 * 1024) {
    throw new ImportApiError("Use a database export under 95 KB, or export larger datasets as CSV.", 413);
  }
  try {
    const data = JSON.parse(await file.text()) as { columns?: unknown; rows?: unknown };
    if (Array.isArray(data?.columns) && Array.isArray(data?.rows)) return { columns: data.columns, rows: data.rows };
  } catch {
    // Report invalid JSON and missing columns/rows consistently.
  }
  throw new ImportApiError("The database export must be JSON with columns and rows arrays.", 400);
}

export class ImportApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(message: string, status: number, code = "IMPORT_ERROR") {
    super(message);
    this.name = "ImportApiError";
    this.status = status;
    this.code = code;
  }
}

function extractErrorMessage(rawText: string, status: number): { message: string; code: string } {
  if (status === 401) {
    return {
      code: "UNAUTHENTICATED",
      message: "Sign in before importing records.",
    };
  }
  if (status === 403) {
    return {
      code: "FORBIDDEN",
      message: "Only administrators can import identity records.",
    };
  }
  if (status === 413) {
    return {
      code: "PAYLOAD_TOO_LARGE",
      message: "The upload exceeds the server file-size limit.",
    };
  }

  try {
    const parsed = JSON.parse(rawText) as {
      error?: string | { code?: string; message?: string };
      message?: string;
    };
    if (typeof parsed.error === "string" && parsed.error.trim()) {
      return { code: "API_ERROR", message: parsed.error };
    }
    if (parsed.error && typeof parsed.error === "object" && parsed.error.message) {
      return {
        code: parsed.error.code ?? "API_ERROR",
        message: parsed.error.message,
      };
    }
    if (typeof parsed.message === "string" && parsed.message.trim()) {
      return { code: "API_ERROR", message: parsed.message };
    }
  } catch {
    // Non-JSON response body
  }

  if (status === 404) {
    return {
      code: "ENDPOINT_UNAVAILABLE",
      message: "The import API is unavailable.",
    };
  }

  return {
    code: "API_ERROR",
    message: `Import failed with HTTP ${status}.`,
  };
}

export async function uploadIdentityCsv(
  file: File,
  options: {
    onProgress?: (percent: number) => void;
    signal?: AbortSignal;
    accessToken?: string;
    mapping?: ApprovedMapping;
  } = {},
): Promise<CsvImportSummary> {
  const { onProgress, signal, accessToken, mapping } = options;

  const records = isDatabaseExport(file) ? await readDatabaseExport(file) : null;
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", records ? "/api/v1/identities/import/records" : "/api/v1/identities/import", true);
    xhr.withCredentials = true;
    if (accessToken) {
      xhr.setRequestHeader("Authorization", `Bearer ${accessToken}`);
    }

    const onAbort = () => {
      xhr.abort();
      reject(new ImportApiError("Upload cancelled by user.", 0, "ABORTED"));
    };

    if (signal) {
      if (signal.aborted) {
        onAbort();
        return;
      }
      signal.addEventListener("abort", onAbort, { once: true });
    }

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && onProgress) {
        onProgress(Math.min(99, Math.round((event.loaded / event.total) * 100)));
      }
    };

    xhr.onload = () => {
      signal?.removeEventListener("abort", onAbort);
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          const payload = JSON.parse(xhr.responseText) as {
            success?: boolean;
            data?: CsvImportSummary;
          };
          if (payload.success && payload.data) {
            onProgress?.(100);
            resolve(payload.data);
            return;
          }
          reject(new ImportApiError("Unexpected response format from CSV import API.", xhr.status, "BAD_RESPONSE"));
        } catch {
          reject(new ImportApiError("Invalid JSON response from CSV import API.", xhr.status, "BAD_RESPONSE"));
        }
        return;
      }

      const { message, code } = extractErrorMessage(xhr.responseText, xhr.status);
      reject(new ImportApiError(message, xhr.status, code));
    };

    xhr.onerror = () => {
      signal?.removeEventListener("abort", onAbort);
      reject(
        new ImportApiError(
          "Network error while contacting the backend API. Check that NestJS is running.",
          0,
          "NETWORK_ERROR",
        ),
      );
    };

    if (records) {
      xhr.setRequestHeader("Content-Type", "application/json");
      xhr.send(JSON.stringify({ ...records, mapping }));
      return;
    }
    const formData = new FormData();
    formData.append("file", file);
    if (mapping) formData.append("mapping", JSON.stringify(mapping));
    xhr.send(formData);
  });
}

export async function requestIdentityPreview(
  file: File,
  options: { accessToken?: string; signal?: AbortSignal; headerRow?: number },
): Promise<ImportPreview> {
  const records = isDatabaseExport(file) ? await readDatabaseExport(file) : null;
  const form = new FormData();
  if (!records) form.set("file", file);
  if (!records && options.headerRow !== undefined) form.set("headerRow", String(options.headerRow));
  const headers = new Headers();
  if (options.accessToken) headers.set("Authorization", `Bearer ${options.accessToken}`);
  if (records) headers.set("Content-Type", "application/json");
  const response = await fetch(records ? "/api/v1/identities/import/records/preview" : "/api/v1/identities/import/preview", {
    method: "POST",
    credentials: "include",
    headers,
    body: records ? JSON.stringify(records) : form,
    signal: options.signal,
  });
  if (!response.ok) {
    const error = extractErrorMessage(await response.text(), response.status);
    throw new ImportApiError(error.message, response.status, error.code);
  }
  const payload = await response.json() as { success: boolean; data?: ImportPreview };
  if (payload.success && payload.data) return payload.data;
  throw new ImportApiError("The import preview returned an invalid response.", response.status);
}

export async function refreshIdentityRecords(accessToken?: string): Promise<number | null> {
  try {
    const headers: Record<string, string> = {};
    if (accessToken) {
      headers.Authorization = `Bearer ${accessToken}`;
    }
    const response = await fetch("/api/v1/identities", {
      method: "GET",
      credentials: "include",
      headers,
    });
    if (!response.ok) return null;
    const body = (await response.json()) as { meta?: { total?: number }; data?: unknown[] };
    if (typeof body.meta?.total === "number") return body.meta.total;
    if (Array.isArray(body.data)) return body.data.length;
    return null;
  } catch {
    return null;
  }
}
