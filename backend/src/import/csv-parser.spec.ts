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

  it('rejects empty, oversized, missing required columns, unknown columns, and >500 rows', () => {
    expect(() => parseUtf8IdentityCsv(Buffer.alloc(0))).toThrow(BadRequestException);
    expect(() => parseUtf8IdentityCsv(Buffer.alloc(MAX_CSV_BYTES + 1, 65))).toThrow(
      PayloadTooLargeException,
    );
    expect(() =>
      parseUtf8IdentityCsv(Buffer.from('external_ref,latin_name\nKID-1,Sok Dara\n')),
    ).toThrow(BadRequestException);
    expect(() =>
      parseUtf8IdentityCsv(Buffer.from('external_ref,khmer_name,extra\nKID-1,សុខ ដារ៉ា,x\n')),
    ).toThrow(BadRequestException);

    const many = [
      'external_ref,khmer_name',
      ...Array.from({ length: MAX_CSV_ROWS + 1 }, (_, i) => `KID-${i},សុខ ដារ៉ា`),
    ].join('\n');
    expect(() => parseUtf8IdentityCsv(Buffer.from(many))).toThrow(BadRequestException);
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
