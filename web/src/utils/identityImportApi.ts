import type { ImportMergePlan } from "./importDuplicateCheck";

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
  mergedCount: number;
  rejectedRows: CsvImportRowError[];
};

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
      message: "Authentication required. Please sign in before importing CSV records.",
    };
  }
  if (status === 403) {
    return {
      code: "FORBIDDEN",
      message: "Permission denied. Only Admin users can import identity CSV files.",
    };
  }
  if (status === 413) {
    return {
      code: "PAYLOAD_TOO_LARGE",
      message: "Uploaded CSV exceeds the server file-size limit.",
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
      message: "CSV import API (/api/v1/identities/import) is not available on the backend.",
    };
  }

  return {
    code: "API_ERROR",
    message: `Import failed with HTTP ${status}.`,
  };
}

export function uploadIdentityCsv(
  file: File,
  options: {
    onProgress?: (percent: number) => void;
    onUploadComplete?: () => void;
    signal?: AbortSignal;
    accessToken?: string;
    mergePlan?: ImportMergePlan;
  } = {},
): Promise<CsvImportSummary> {
  const { onProgress, onUploadComplete, signal, accessToken, mergePlan } = options;

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/v1/identities/import", true);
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
        onProgress(Math.min(100, Math.floor((event.loaded / event.total) * 100)));
      }
    };

    xhr.upload.onload = () => {
      onProgress?.(100);
      onUploadComplete?.();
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

    const formData = new FormData();
    formData.append("file", file);
    if (mergePlan) formData.append("mergePlan", JSON.stringify(mergePlan));
    xhr.send(formData);
  });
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
