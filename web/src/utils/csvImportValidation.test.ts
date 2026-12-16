import assert from "node:assert/strict";
import test from "node:test";
import {
  MAX_CSV_BYTES,
  MAX_CSV_ROWS,
  buildCsvTemplateContent,
  validateCsvFileClient,
} from "./csvImportValidation.ts";

function makeCsvFile(content: string | Uint8Array, name = "sample.csv"): File {
  const bytes = typeof content === "string" ? new TextEncoder().encode(content) : content;
  return new File([bytes.slice()], name, { type: "text/csv" });
}

test("buildCsvTemplateContent includes UTF-8 BOM, headers, and Khmer Unicode", () => {
  const csv = buildCsvTemplateContent();
  assert.ok(csv.startsWith("\uFEFF"));
  assert.ok(csv.includes("external_ref,khmer_name,latin_name,date_of_birth,gender"));
  assert.ok(csv.includes("សុខ ដារ៉ា"));
});

test("validateCsvFileClient accepts valid UTF-8 Khmer/Latin CSV", async () => {
  const file = makeCsvFile(
    "\uFEFFexternal_ref,khmer_name,latin_name,date_of_birth,gender\nKID-001,សុខ ដារ៉ា,Sok Dara,1992-05-14,male\n",
  );
  const result = await validateCsvFileClient(file);
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.totalRows, 1);
    assert.equal(result.previewRows[0].values.khmer_name, "សុខ ដារ៉ា");
    assert.equal(result.warnings.length, 0);
  }
});

test("validateCsvFileClient rejects non-csv, empty, oversized, and invalid UTF-8 files", async () => {
  const nonCsv = await validateCsvFileClient(makeCsvFile("a,b\n1,2\n", "data.txt"));
  assert.equal(nonCsv.ok, false);

  const empty = await validateCsvFileClient(makeCsvFile(new Uint8Array(0)));
  assert.equal(empty.ok, false);

  const oversized = await validateCsvFileClient(
    makeCsvFile(new Uint8Array(MAX_CSV_BYTES + 1)),
  );
  assert.equal(oversized.ok, false);

  const invalidUtf8 = await validateCsvFileClient(
    makeCsvFile(new Uint8Array([0xff, 0xfe, 0x00])),
  );
  assert.equal(invalidUtf8.ok, false);
});

test("validateCsvFileClient rejects missing required columns, unknown columns, and >500 rows", async () => {
  const missingCol = await validateCsvFileClient(
    makeCsvFile("external_ref,latin_name\nKID-1,Sok Dara\n"),
  );
  assert.equal(missingCol.ok, false);

  const unknownCol = await validateCsvFileClient(
    makeCsvFile("external_ref,khmer_name,extra_col\nKID-1,សុខ ដារ៉ា,foo\n"),
  );
  assert.equal(unknownCol.ok, false);

  const manyRows = [
    "external_ref,khmer_name",
    ...Array.from({ length: MAX_CSV_ROWS + 1 }, (_, i) => `KID-${i},សុខ ដារ៉ា`),
  ].join("\n");
  const tooMany = await validateCsvFileClient(makeCsvFile(manyRows));
  assert.equal(tooMany.ok, false);
});
