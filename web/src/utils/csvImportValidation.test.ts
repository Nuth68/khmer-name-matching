import assert from "node:assert/strict";
import test from "node:test";
import * as XLSX from "xlsx";
import {
  MAX_CSV_BYTES,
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
    assert.equal(result.rows[0].canonicalValues.khmer_name, "សុខ ដារ៉ា");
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

test("validateCsvFileClient accepts name aliases and preserves additional columns for preview", async () => {
  const result = await validateCsvFileClient(
    makeCsvFile("Noms,extra_col\nSok Dara,foo\n"),
  );
  assert.ok(result.ok);
  assert.deepEqual(result.headers, ["Noms", "extra_col"]);
  assert.deepEqual(result.previewRows[0].values, { Noms: "Sok Dara", extra_col: "foo" });
  assert.equal(result.previewRows[0].canonicalValues.latin_name, "Sok Dara");
});

test("validateCsvFileClient accepts Khmer name headers in Excel sheets", async () => {
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([["Student directory"]]), "Cover");
  const khmerNameHeader = "ឈ្មោះជា\u200Bខ្មែរ";
  const sheet = XLSX.utils.aoa_to_sheet([
    ["Student list"],
    ["លេខរៀង", "អត្តលេខនិស្សិត", "ឈ្មោះជាឡាតាំង", khmerNameHeader, "ថ្ងៃខែឆ្នាំកំណើត", "ភេទ", "group"],
    [1, "STU-001", "Sok Dara", "សុខ ដារ៉ា", "2003-05-15", "ប្រុស", "A"],
    [],
    [2, "STU-002", "Chan Thida", "ចាន់ ធីតា", "2002-03-10", "ស្រី", "B"],
  ]);
  XLSX.utils.book_append_sheet(workbook, sheet, "Students");
  const bytes = XLSX.write(workbook, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
  const file = new File([bytes], "students.xlsx", {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });

  const result = await validateCsvFileClient(file);
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.totalRows, 2);
    assert.equal(result.previewRows[0].values[khmerNameHeader], "សុខ ដារ៉ា");
    assert.equal(result.rows[0].canonicalValues.external_ref, "STU-001");
    assert.equal(result.rows[0].rowNumber, 3);
    assert.equal(result.rows[1].rowNumber, 5);
  }
});

test("validateCsvFileClient rejects files without a name column", async () => {
  const missingName = await validateCsvFileClient(
    makeCsvFile("external_ref,extra_col\nKID-1,foo\n"),
  );
  assert.equal(missingName.ok, false);
});

test("validateCsvFileClient accepts 1,595 rows within the file-size limit", async () => {
  const rowCount = 1_595;
  const manyRows = [
    "external_ref,khmer_name",
    ...Array.from({ length: rowCount }, (_, i) => `KID-${i},សុខ ដារ៉ា`),
  ].join("\n");
  const result = await validateCsvFileClient(makeCsvFile(manyRows));
  assert.ok(result.ok);
  assert.equal(result.totalRows, rowCount);
  assert.equal(result.previewRows.length, 5);
  assert.equal(result.rows.length, rowCount);
  assert.equal(result.rows[rowCount - 1].rowNumber, rowCount + 1);
});
