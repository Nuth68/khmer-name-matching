const EXTERNAL_REF_RE = /^[A-Za-z0-9._:-]{1,64}$/;
const DOB_RE = /^\d{4}-\d{2}-\d{2}$/;
const CONTROL_CHARS_RE = /\p{Cc}/u;
const MARKUP_RE = /[<>]/u;
const KHMER_SCRIPT_RE = /\p{Script=Khmer}/u;
const VALID_GENDERS = new Set(['male', 'female', 'other', 'unknown']);

export interface ValidatedIdentityCsvRow {
  externalRef: string;
  khmerName: string;
  khmerNormalized: string;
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

export function validateCsvIdentityRow(values: Record<string, string>): RowValidationResult {
  const externalRef = (values.external_ref ?? '').trim();
  if (!EXTERNAL_REF_RE.test(externalRef)) {
    return {
      ok: false,
      code: 'VALIDATION_ERROR',
      reason: 'external_ref must be 1-64 characters matching ^[A-Za-z0-9._:-]+$.',
    };
  }

  const khmerName = normalizeName(values.khmer_name ?? '');
  if (!khmerName || Array.from(khmerName).length > 150) {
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

  const rawLatin = normalizeName(values.latin_name ?? '');
  let latinName: string | null = null;
  if (rawLatin) {
    if (Array.from(rawLatin).length > 150 || CONTROL_CHARS_RE.test(rawLatin) || MARKUP_RE.test(rawLatin)) {
      return {
        ok: false,
        code: 'VALIDATION_ERROR',
        reason: 'latin_name must be 1-150 characters with no markup or control characters.',
      };
    }
    latinName = rawLatin;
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

  const rawGender = (values.gender ?? '').trim().toLowerCase();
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
      khmerNormalized: khmerName.toLowerCase(),
      latinName,
      latinNormalized: latinName ? latinName.toLowerCase() : null,
      dateOfBirth,
      gender,
    },
  };
}
