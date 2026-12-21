import {
  canSeeArchived,
  normalizeSearchTerm,
  parseListQuery,
  parseRecordIdentifier,
  parseSearchQuery,
  readIdentityBody,
  redactIdentityForRole,
  validateIdentityValues,
} from './identity-input.js';

const UUID = '33333333-3333-4333-8333-333333333331';

describe('identity input helpers', () => {
  describe('normalizeSearchTerm', () => {
    it('normalizes Latin case and whitespace while preserving Khmer marks', () => {
      expect(normalizeSearchTerm('  Sok   Dara ')).toBe('sok dara');
      expect(normalizeSearchTerm('សុខ   ដារ៉ា')).toBe('សុខ ដារ៉ា');
      expect(normalizeSearchTerm('   ')).toBeNull();
      expect(normalizeSearchTerm(undefined)).toBeNull();
    });

    it('rejects non-strings, control characters and oversized terms', () => {
      expect(() => normalizeSearchTerm(['a'])).toThrow('q must be a single string');
      expect(() => normalizeSearchTerm('bad\u0000term')).toThrow('control characters');
      expect(() => normalizeSearchTerm('x'.repeat(151))).toThrow('at most 150');
    });
  });

  describe('parseListQuery', () => {
    it('applies bounded defaults', () => {
      expect(parseListQuery({})).toEqual({
        page: 1,
        limit: 20,
        offset: 0,
        q: null,
        status: null,
      });
      expect(parseListQuery({}, { defaultLimit: 100 }).limit).toBe(100);
    });

    it('parses page, limit, search and status', () => {
      expect(parseListQuery({ page: '3', limit: '10', q: ' Sok ', status: 'active' })).toEqual({
        page: 3,
        limit: 10,
        offset: 20,
        q: 'sok',
        status: 'active',
      });
    });

    it('rejects out-of-range, unknown and restricted inputs', () => {
      expect(() => parseListQuery({ page: '0' })).toThrow('page must be an integer');
      expect(() => parseListQuery({ limit: '0' })).toThrow('limit must be an integer');
      expect(() => parseListQuery({ limit: '101' })).toThrow('limit must be an integer');
      expect(() => parseListQuery({ sort: 'name' })).toThrow('Unexpected query parameter');
      expect(() => parseListQuery({ status: 'deleted' })).toThrow('status must be one of');
      expect(() => parseListQuery({ status: 'inactive' })).toThrow(
        'Archived records require administrator access.',
      );
      expect(parseListQuery({ status: 'inactive' }, { canSeeArchived: true }).status).toBe(
        'inactive',
      );
    });
  });

  describe('parseSearchQuery', () => {
    it('requires q and parses filters with bounded pagination', () => {
      expect(parseSearchQuery({ q: ' Sok ', script: 'LATIN', minScore: '80', page: '2' })).toEqual({
        page: 2,
        limit: 20,
        offset: 20,
        q: 'sok',
        status: null,
        script: 'latin',
        minScore: 80,
        mode: 'intelligent',
      });
      expect(parseSearchQuery({ q: 'x', mode: 'EXACT' }).mode).toBe('exact');
    });

    it('rejects missing q, unknown parameters and invalid filter values', () => {
      expect(() => parseSearchQuery({})).toThrow('q is required for search.');
      expect(() => parseSearchQuery({ q: 'x', sort: 'name' })).toThrow(
        'Unexpected query parameter',
      );
      expect(() => parseSearchQuery({ q: 'x', script: 'cyrillic' })).toThrow(
        'script must be one of',
      );
      expect(() => parseSearchQuery({ q: 'x', minScore: '-1' })).toThrow(
        'minScore must be an integer',
      );
      expect(() => parseSearchQuery({ q: 'x', mode: 'fuzzy' })).toThrow(
        'mode must be intelligent or exact',
      );
    });

    it('reuses the archived-record access rule', () => {
      expect(() => parseSearchQuery({ q: 'x', status: 'inactive' })).toThrow(
        'Archived records require administrator access.',
      );
      expect(
        parseSearchQuery({ q: 'x', status: 'inactive' }, { canSeeArchived: true }).status,
      ).toBe('inactive');
    });
  });

  describe('parseRecordIdentifier', () => {
    it('accepts UUIDs and external references', () => {
      expect(parseRecordIdentifier(UUID)).toBe(UUID);
      expect(parseRecordIdentifier('STU-0001')).toBe('STU-0001');
      expect(parseRecordIdentifier(' FIX-T320-001 ')).toBe('FIX-T320-001');
    });

    it('rejects empty, too long or unsupported identifiers', () => {
      expect(() => parseRecordIdentifier('')).toThrow('Record identifier must be');
      expect(() => parseRecordIdentifier('bad id!')).toThrow('Record identifier must be');
      expect(() => parseRecordIdentifier('x'.repeat(65))).toThrow('Record identifier must be');
      expect(() => parseRecordIdentifier(undefined)).toThrow('Record identifier is required.');
    });
  });

  describe('readIdentityBody', () => {
    it('requires a Khmer primary name on create', () => {
      expect(() => readIdentityBody({ latin_name: 'Sok Dara' }, { partial: false })).toThrow(
        'Khmer full name is required.',
      );
      expect(readIdentityBody({ khmer_name: 'សុខ ដារ៉ា' }, { partial: false })).toEqual({
        khmer_name: 'សុខ ដារ៉ា',
      });
    });

    it('rejects unknown fields and non-string values', () => {
      expect(() =>
        readIdentityBody({ khmer_name: 'សុខ ដារ៉ា', phone: '010' }, { partial: false }),
      ).toThrow('Unexpected field');
      expect(() => readIdentityBody({ khmer_name: 5 }, { partial: false })).toThrow(
        'khmer_name must be a string',
      );
    });

    it('requires at least one field for updates and never clears the Khmer name', () => {
      expect(() => readIdentityBody({}, { partial: true })).toThrow('at least one identity field');
      expect(() => readIdentityBody({ khmer_name: '  ' }, { partial: true })).toThrow(
        'Khmer full name is required.',
      );
      expect(readIdentityBody({ latin_name: '' }, { partial: true })).toEqual({ latin_name: '' });
    });
  });

  describe('validateIdentityValues', () => {
    it('returns normalized name forms for PostgreSQL', () => {
      expect(
        validateIdentityValues(
          {
            khmer_name: 'សុខ  ដារ៉ា',
            latin_name: 'Sok Dara',
            date_of_birth: '2003-05-15',
            gender: 'female',
          },
          'KID-1',
        ),
      ).toEqual({
        externalRef: 'KID-1',
        khmerName: 'សុខ ដារ៉ា',
        khmerNormalized: 'សុខ ដារ៉ា',
        latinName: 'Sok Dara',
        latinNormalized: 'sok dara',
        dateOfBirth: '2003-05-15',
        gender: 'female',
      });
    });

    it('rejects invalid dates, genders and markup', () => {
      expect(() =>
        validateIdentityValues(
          { khmer_name: 'សុខ ដារ៉ា', date_of_birth: '2003-02-30' },
          'KID-1',
        ),
      ).toThrow('date_of_birth must be a valid');
      expect(() =>
        validateIdentityValues({ khmer_name: 'សុខ ដារ៉ា', gender: 'robot' }, 'KID-1'),
      ).toThrow('gender must be');
      expect(() =>
        validateIdentityValues({ khmer_name: '<b>សុខ</b>' }, 'KID-1'),
      ).toThrow('markup or control');
    });
  });

  it('applies the read policy by role', () => {
    const row = { id: UUID, date_of_birth: '2003-05-15', gender: 'female', status: 'active' };
    expect(redactIdentityForRole(row, 'VIEWER')).toEqual({
      id: UUID,
      date_of_birth: '2003',
      gender: null,
      status: 'active',
    });
    expect(redactIdentityForRole(row, 'REVIEWER')).toEqual(row);
    expect(canSeeArchived('ADMIN')).toBe(true);
    expect(canSeeArchived('SUPERADMIN')).toBe(true);
    expect(canSeeArchived('REVIEWER')).toBe(false);
    expect(canSeeArchived('VIEWER')).toBe(false);
  });
});
