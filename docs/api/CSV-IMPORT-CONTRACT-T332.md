# T332 — CSV Import Contract & Validation Rules

**Linked Tasks:** T332 (Contract) → T333 (W7-01 Backend API) & T334 (W7-02 Frontend)  
**Endpoint:** `POST /api/v1/identities/import` (`ADMIN` only, `multipart/form-data`, field `file`)

## 1. File & Encoding Rules
- **Format:** `.csv` (RFC-4180 comma-separated values) or `.xlsx` (Excel workbook)
- **CSV encoding:** Valid UTF-8 (optional UTF-8 BOM `\uFEFF` stripped automatically); Khmer combining marks preserved via Unicode NFC normalization.
- **File size limit:** `MAX_FILE_BYTES = 52,428,800` (50 MB in the upload UI).

## 2. Columns

| Column | Required | Validation Rule |
|---|---|---|
| `external_ref` | Yes | 1–64 chars matching `^[A-Za-z0-9._:-]+$`; unique per organization |
| `khmer_name` | Yes | 1–150 Unicode code points after trim; must contain Khmer script; no markup or control chars |
| `latin_name` | No | 1–150 Unicode code points after trim if present; no markup or control chars |
| `date_of_birth` | No | `YYYY-MM-DD`, plausible (not future, within 120 years) |
| `gender` | No | `male`, `female`, `other`, or `unknown` |

## 3. Transaction & Duplicate Policy
- **File-level failures** (missing file, non-UTF-8, missing required columns, unknown columns, >50 MB) reject the entire upload (`400` or `413`) with zero rows written.
- Before upload, the import UI checks every incoming row against later rows in the file and saved records using the names duplicate-check API. Only likely name matches (score 80 or higher) are shown for reviewer decisions. Exact `external_ref` collisions are handled by import validation and do not by themselves create a duplicate-review pair.
- The upload may include an optional multipart `mergePlan` JSON field containing `skipRows`, `rowOverrides`, and `existingUpdates`. Only reviewer-approved pairs are merged. Reviewers choose which record's values to keep for conflicting name, date-of-birth, or gender fields; nonconflicting values fill blanks. For duplicate rows within the file, the earlier row is retained. The retained record keeps its external reference; alternate references are not stored as aliases.
- Merge updates and new identity inserts run in the same PostgreSQL transaction. A missing saved-record target or invalid merge plan rolls back the transaction. The response includes `mergedCount`; ordinary row-level failures continue to use per-row savepoints and are returned in `rejectedRows`.
- Similarity results are candidates for human review, not proof of identity. A reviewer can mark a pair as different and keep both rows; exact external-reference uniqueness and row validation still apply.
