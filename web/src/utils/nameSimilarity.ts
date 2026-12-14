export type RomanisationVariantKind =
  | "mock-reference"
  | "spelling-candidate"
  | "spacing-candidate"
  | "name-order-candidate";

export type ComparisonType =
  | "khmer_khmer"
  | "latin_latin"
  | "khmer_latin"
  | "mixed"
  | "unknown";

export type ConfidenceLevel = "low" | "medium" | "high" | null;

export interface NameSimilarityResult {
  score: number | null;
  confidenceLevel: ConfidenceLevel;
  comparisonType: ComparisonType;
  method: "levenshtein" | "dictionary-assisted" | "hybrid-xgboost" | "unavailable";
  explanation: string;
  distance: number | null;
  maxLength: number | null;
  matchedVariant: string | null;
  variantType: RomanisationVariantKind | null;
}

interface PublicCompareDetails {
  normalizedFirstName: string | null;
  normalizedSecondName: string | null;
  matchedVariant: string | null;
  variantType: string | null;
  distance: number | null;
  maxLength: number | null;
}

interface PublicCompareResult {
  score: number | null;
  confidenceLevel: ConfidenceLevel;
  comparisonType: ComparisonType;
  method: NameSimilarityResult["method"];
  explanation: string;
  details: PublicCompareDetails;
  thresholdVersion: string | null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isNullableInteger(value: unknown, minimum: number): boolean {
  return (
    value === null ||
    (typeof value === "number" && Number.isInteger(value) && value >= minimum)
  );
}

function isNullableString(value: unknown): boolean {
  return value === null || typeof value === "string";
}

function isVariantType(value: unknown): value is RomanisationVariantKind {
  return (
    value === "mock-reference" ||
    value === "spelling-candidate" ||
    value === "spacing-candidate" ||
    value === "name-order-candidate"
  );
}

function isComparisonType(value: unknown): value is ComparisonType {
  return (
    value === "khmer_khmer" ||
    value === "latin_latin" ||
    value === "khmer_latin" ||
    value === "mixed" ||
    value === "unknown"
  );
}

function isConfidenceLevel(value: unknown): value is ConfidenceLevel {
  return value === null || value === "low" || value === "medium" || value === "high";
}

function isPublicCompareResult(value: unknown): value is PublicCompareResult {
  if (!isRecord(value) || !isRecord(value.details)) {
    return false;
  }

  const details = value.details;

  return (
    (value.score === null ||
      (typeof value.score === "number" &&
        Number.isInteger(value.score) &&
        value.score >= 0 &&
        value.score <= 100)) &&
    isConfidenceLevel(value.confidenceLevel) &&
    isComparisonType(value.comparisonType) &&
    (value.method === "levenshtein" ||
      value.method === "dictionary-assisted" ||
      value.method === "hybrid-xgboost" ||
      value.method === "unavailable") &&
    typeof value.explanation === "string" &&
    isNullableString(details.normalizedFirstName) &&
    isNullableString(details.normalizedSecondName) &&
    isNullableString(details.matchedVariant) &&
    isNullableString(details.variantType) &&
    isNullableInteger(details.distance, 0) &&
    isNullableInteger(details.maxLength, 0) &&
    isNullableString(value.thresholdVersion)
  );
}

function errorMessage(payload: unknown, status: number): string {
  if (isRecord(payload) && isRecord(payload.error)) {
    if (typeof payload.error.message === "string" && payload.error.message.trim()) {
      return payload.error.message;
    }
  }

  // Tolerate the previous `{ error: "..." }` shape during rollout.
  if (isRecord(payload) && typeof payload.error === "string" && payload.error.trim()) {
    return payload.error;
  }

  return `Similarity API request failed (${status}).`;
}

export async function compareNames(
  firstName: string,
  secondName: string,
  signal?: AbortSignal,
): Promise<NameSimilarityResult> {
  // Always go through NestJS (public API); NestJS forwards to FastAPI.
  const response = await fetch("/api/v1/names/compare", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ firstName, secondName }),
    signal,
  });

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new Error("The similarity API returned an invalid response.");
  }

  if (!response.ok) {
    throw new Error(errorMessage(payload, response.status));
  }

  if (
    !isRecord(payload) ||
    payload.success !== true ||
    !isPublicCompareResult(payload.data)
  ) {
    throw new Error("The similarity API response has an unexpected format.");
  }

  const data = payload.data;

  return {
    score: data.score,
    confidenceLevel: data.confidenceLevel,
    comparisonType: data.comparisonType,
    method: data.method,
    explanation: data.explanation,
    distance: data.details.distance,
    maxLength: data.details.maxLength,
    matchedVariant: data.details.matchedVariant,
    variantType: isVariantType(data.details.variantType) ? data.details.variantType : null,
  };
}
