# T332 — CSV Import Contract & Validation Rules

**Linked Tasks:** T332 (Contract) → T333 (W7-01 Backend API) & T334 (W7-02 Frontend)  
**Endpoint:** `POST /api/v1/identities/import` (`ADMIN` only, `multipart/form-data`, field `file`)

## 1. File & Encoding Rules
- **Format:** `.csv` (RFC-4180 comma-separated values)
- **Encoding:** Valid UTF-8 (optional UTF-8 BOM `\uFEFF` stripped automatically); Khmer combining marks preserved via Unicode NFC normalization.
- **Limits:** `MAX_FILE_BYTES = 1,048,576` (1 MB), `MAX_ROWS = 500` data rows.

## 2. Columns

| Column | Required | Validation Rule |
|---|---|---|
| `external_ref` | Yes | 1–64 chars matching `^[A-Za-z0-9._:-]+$`; unique per organization |
| `khmer_name` | Yes | 1–150 Unicode code points after trim; must contain Khmer script; no markup or control chars |
| `latin_name` | No | 1–150 Unicode code points after trim if present; no markup or control chars |
| `date_of_birth` | No | `YYYY-MM-DD`, plausible (not future, within 120 years) |
| `gender` | No | `male`, `female`, `other`, or `unknown` |

## 3. Transaction & Duplicate Policy
- **File-level failures** (missing file, non-UTF-8, missing required columns, unknown columns, >1 MB, >500 rows) reject the entire upload (`400` or `413`) with zero rows written.
- **Row-level failures** use per-row PostgreSQL `SAVEPOINT`s: valid rows are committed atomically (`identity_records` + `identity_names`), while invalid or duplicate rows (`DUPLICATE_EXTERNAL_REF`, `IN_FILE_DUPLICATE_REF`, `VALIDATION_ERROR`) roll back to the savepoint and are returned in `rejectedRows`. **No automatic merging is ever performed.**
