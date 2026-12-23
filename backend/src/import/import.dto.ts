import { randomUUID } from 'node:crypto';

const EXTERNAL_REF_RE = /^[A-Za-z0-9._:-]{1,64}$/;
const DOB_RE = /^\d{4}-\d{2}-\d{2}$/;
const CONTROL_CHARS_RE = /\p{Cc}/u;
const MARKUP_RE = /[<>]/u;
const KHMER_SCRIPT_RE = /\p{Script=Khmer}/u;
const VALID_GENDERS = new Set(['male', 'female', 'other', 'unknown']);

export interface ValidatedIdentityCsvRow {
  externalRef: string;
  khmerName: string | null;
  khmerNormalized: string | null;
  latinName: string | null;
  latinNormalized: string | null;
  dateOfBirth: string | null;
  gender: 'male' | 'female' | 'other' | 'unknown' | null;
}

export type RowValidationResult =
  | { ok: true; data: ValidatedIdentityCsvRow }
  | { ok: false; code: string; reason: string };

function normalizeName(raw: string): string {
  return raw.normalize('NFC').trim().replace(/\s+/gu, ' ');
}

function validateDob(raw: string): string | null {
  if (!DOB_RE.test(raw)) return null;
  const parsed = new Date(`${raw}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== raw) {
    return null;
  }
  const now = new Date();
  const minDate = new Date(Date.UTC(now.getUTCFullYear() - 120, now.getUTCMonth(), now.getUTCDate()));
  if (parsed > now || parsed < minDate) {
    return null;
  }
  return raw;
}

export function validateCsvIdentityRow(
  values: Record<string, string>,
  rowNumber = 0,
): RowValidationResult {
  const rawRef = (values.external_ref ?? '').trim();
  const externalRef = rawRef || `CSV-${rowNumber || 1}-${randomUUID().slice(0, 8)}`;
  if (!EXTERNAL_REF_RE.test(externalRef)) {
    return {
      ok: false,
      code: 'VALIDATION_ERROR',
      reason: 'external_ref must be 1-64 characters matching ^[A-Za-z0-9._:-]+$.',
    };
  }

  let khmerName: string | null = normalizeName(values.khmer_name ?? '') || null;
  if (khmerName) {
    if (Array.from(khmerName).length > 150) {
      return {
        ok: false,
        code: 'VALIDATION_ERROR',
        reason: 'khmer_name must be 1 to 150 Unicode code points.',
      };
    }
    if (CONTROL_CHARS_RE.test(khmerName) || MARKUP_RE.test(khmerName)) {
      return {
        ok: false,
        code: 'VALIDATION_ERROR',
        reason: 'khmer_name contains disallowed markup or control characters.',
      };
    }
    if (!KHMER_SCRIPT_RE.test(khmerName)) {
      return {
        ok: false,
        code: 'VALIDATION_ERROR',
        reason: 'khmer_name must contain Khmer script characters.',
      };
    }
  }

  let latinName: string | null = normalizeName(values.latin_name ?? '') || null;
  if (latinName) {
    if (Array.from(latinName).length > 150 || CONTROL_CHARS_RE.test(latinName) || MARKUP_RE.test(latinName)) {
      return {
        ok: false,
        code: 'VALIDATION_ERROR',
        reason: 'latin_name must be 1-150 characters with no markup or control characters.',
      };
    }
  }

  const combinedParts = [values.first_name ?? '', values.last_name ?? '']
    .map((p) => normalizeName(p))
    .filter(Boolean)
    .join(' ');
  const genericName = normalizeName(values.name ?? '') || combinedParts;
  if (genericName) {
    if (Array.from(genericName).length > 150 || CONTROL_CHARS_RE.test(genericName) || MARKUP_RE.test(genericName)) {
      return {
        ok: false,
        code: 'VALIDATION_ERROR',
        reason: 'name must be 1-150 characters with no markup or control characters.',
      };
    }
    if (KHMER_SCRIPT_RE.test(genericName)) {
      if (!khmerName) khmerName = genericName;
    } else if (!latinName) {
      latinName = genericName;
    }
  }

  if (!khmerName && !latinName) {
    return {
      ok: false,
      code: 'VALIDATION_ERROR',
      reason: 'At least one name value (name, khmer_name, or latin_name) is required.',
    };
  }

  const rawDob = (values.date_of_birth ?? '').trim();
  let dateOfBirth: string | null = null;
  if (rawDob) {
    dateOfBirth = validateDob(rawDob);
    if (!dateOfBirth) {
      return {
        ok: false,
        code: 'VALIDATION_ERROR',
        reason: 'date_of_birth must be a valid YYYY-MM-DD date within the last 120 years.',
      };
    }
  }

  const rawGenderInput = (values.gender ?? '').trim().toLowerCase();
  const rawGender =
    rawGenderInput === 'm' || rawGenderInput === 'ប្រុស' || rawGenderInput === 'បុរស'
      ? 'male'
      : rawGenderInput === 'f' || rawGenderInput === 'ស្រី' || rawGenderInput === 'ស្ត្រី'
        ? 'female'
        : rawGenderInput;
  let gender: ValidatedIdentityCsvRow['gender'] = null;
  if (rawGender) {
    if (!VALID_GENDERS.has(rawGender)) {
      return {
        ok: false,
        code: 'VALIDATION_ERROR',
        reason: 'gender must be male, female, other, or unknown.',
      };
    }
    gender = rawGender as ValidatedIdentityCsvRow['gender'];
  }

  return {
    ok: true,
    data: {
      externalRef,
      khmerName,
      khmerNormalized: khmerName ? khmerName.toLowerCase() : null,
      latinName,
      latinNormalized: latinName ? latinName.toLowerCase() : null,
      dateOfBirth,
      gender,
    },
  };
}
