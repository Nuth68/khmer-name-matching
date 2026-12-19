import { BadRequestException, PayloadTooLargeException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { MAX_CSV_BYTES, MAX_CSV_ROWS, parseUtf8IdentityCsv } from './csv-parser.js';
import { validateCsvIdentityRow } from './import.dto.js';

describe('CSV Import Parser & Row Validation', () => {
  it('parses UTF-8 BOM CSV preserving Khmer Unicode', () => {
    const csv = '\uFEFFexternal_ref,khmer_name,latin_name,date_of_birth,gender\r\nKID-1,សុខ ដារ៉ា,Sok Dara,1992-05-14,male\r\n';
    const parsed = parseUtf8IdentityCsv(Buffer.from(csv, 'utf8'));
    expect(parsed.rows).toHaveLength(1);
    expect(parsed.rows[0].values.khmer_name).toBe('សុខ ដារ៉ា');
  });

  it('rejects empty, oversized, missing name column, and >500 rows', () => {
    expect(() => parseUtf8IdentityCsv(Buffer.alloc(0))).toThrow(BadRequestException);
    expect(() => parseUtf8IdentityCsv(Buffer.alloc(MAX_CSV_BYTES + 1, 65))).toThrow(
      PayloadTooLargeException,
    );
    expect(() =>
      parseUtf8IdentityCsv(Buffer.from('external_ref,grade\nKID-1,10\n')),
    ).toThrow(BadRequestException);

    const many = [
      'external_ref,khmer_name',
      ...Array.from({ length: MAX_CSV_ROWS + 1 }, (_, i) => `KID-${i},សុខ ដារ៉ា`),
    ].join('\n');
    expect(() => parseUtf8IdentityCsv(Buffer.from(many))).toThrow(BadRequestException);
  });

  it('accepts general CSVs with flexible name headers, extra columns, and missing external_ref', () => {
    const csv = 'Full Name,Sex,Grade,DOB\nSok Dara,M,10A,2005-03-10\nមុនី រម្យ,F,10B,2005-07-22\n';
    const parsed = parseUtf8IdentityCsv(Buffer.from(csv, 'utf8'));
    expect(parsed.rows).toHaveLength(2);

    const row1 = validateCsvIdentityRow(parsed.rows[0].values, parsed.rows[0].rowNumber);
    expect(row1.ok).toBe(true);
    if (row1.ok) {
      expect(row1.data.latinName).toBe('Sok Dara');
      expect(row1.data.khmerName).toBeNull();
      expect(row1.data.gender).toBe('male');
      expect(row1.data.externalRef).toMatch(/^CSV-2-/);
    }

    const row2 = validateCsvIdentityRow(parsed.rows[1].values, parsed.rows[1].rowNumber);
    expect(row2.ok).toBe(true);
    if (row2.ok) {
      expect(row2.data.khmerName).toBe('មុនី រម្យ');
      expect(row2.data.gender).toBe('female');
    }
  });

  it('validates row fields and rejects markup, missing Khmer script, and future DOB', () => {
    const ok = validateCsvIdentityRow({
      external_ref: 'KID-001',
      khmer_name: 'សុខ ដារ៉ា',
      latin_name: 'Sok Dara',
      date_of_birth: '1992-05-14',
      gender: 'male',
    });
    expect(ok.ok).toBe(true);

    const noKhmer = validateCsvIdentityRow({ external_ref: 'KID-002', khmer_name: 'Sok Dara' });
    expect(noKhmer.ok).toBe(false);

    const markup = validateCsvIdentityRow({
      external_ref: 'KID-003',
      khmer_name: '<script>សុខ</script>',
    });
    expect(markup.ok).toBe(false);

    const futureDob = validateCsvIdentityRow({
      external_ref: 'KID-004',
      khmer_name: 'សុខ ដារ៉ា',
      date_of_birth: '2099-01-01',
    });
    expect(futureDob.ok).toBe(false);
  });
});
