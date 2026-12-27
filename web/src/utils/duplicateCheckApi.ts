export type DuplicateMatchDecision = "no_match" | "review" | "likely_match" | "unavailable";
export type DuplicateMatchedBy = "spelling" | "variant" | "similarity";

export interface DuplicateCandidateScore {
  candidate: string;
  spelling: number | null;
  variant: number | null;
  phonetic: number | null;
  score: number | null;
  matchedBy: DuplicateMatchedBy;
  decision: DuplicateMatchDecision;
}

export interface DuplicateCheckResult {
  name: string;
  results: DuplicateCandidateScore[];
  bestMatch: string | null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isNullableScore(value: unknown): value is number | null {
  return (
    value === null ||
    (typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 100)
  );
}

function isDuplicateCheckResult(value: unknown): value is DuplicateCheckResult {
  return (
    isRecord(value) &&
    typeof value.name === "string" &&
    Array.isArray(value.results) &&
    value.results.every(
      (item) =>
        isRecord(item) &&
        typeof item.candidate === "string" &&
        isNullableScore(item.spelling) &&
        isNullableScore(item.variant) &&
        isNullableScore(item.phonetic) &&
        isNullableScore(item.score) &&
        (item.matchedBy === "spelling" ||
          item.matchedBy === "variant" ||
          item.matchedBy === "similarity") &&
        (item.decision === "no_match" ||
          item.decision === "review" ||
          item.decision === "likely_match" ||
          item.decision === "unavailable"),
    ) &&
    (value.bestMatch === null || typeof value.bestMatch === "string")
  );
}

function responseError(payload: unknown, status: number): string {
  if (!isRecord(payload)) return `Duplicate check failed (HTTP ${status}).`;

  if (typeof payload.message === "string" && payload.message.trim()) {
    return payload.message;
  }
  if (typeof payload.error === "string" && payload.error.trim()) {
    return payload.error;
  }
  if (
    isRecord(payload.error) &&
    typeof payload.error.message === "string" &&
    payload.error.message.trim()
  ) {
    return payload.error.message;
  }

  return `Duplicate check failed (HTTP ${status}).`;
}

export async function checkDuplicateNames(
  name: string,
  candidates: string[],
  signal?: AbortSignal,
): Promise<DuplicateCheckResult> {
  const response = await fetch("/api/v1/names/duplicates/check", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, candidates }),
    signal,
  });

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new Error("The duplicate check API returned an invalid response.");
  }

  if (!response.ok) {
    throw new Error(responseError(payload, response.status));
  }

  if (!isRecord(payload) || payload.success !== true || !isDuplicateCheckResult(payload.data)) {
    throw new Error("The duplicate check API response has an unexpected format.");
  }

  return payload.data;
}
