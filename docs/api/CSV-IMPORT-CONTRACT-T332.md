# T332 — CSV Import Contract & Validation Rules

**Linked Tasks:** T332 (Contract) → T333 (W7-01 Backend API) & T334 (W7-02 Frontend)  
**Endpoint:** `POST /api/v1/identities/import` (`ADMIN` only, `multipart/form-data`, field `file`)

## 1. File & Encoding Rules
- **Format:** `.csv` (RFC-4180 comma-separated values)
- **Encoding:** Valid UTF-8 (optional UTF-8 BOM `\uFEFF` stripped automatically); Khmer combining marks preserved via Unicode NFC normalization.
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
- **Row-level failures** use per-row PostgreSQL `SAVEPOINT`s: valid rows are committed atomically (`identity_records` + `identity_names`), while invalid or duplicate rows (`DUPLICATE_EXTERNAL_REF`, `IN_FILE_DUPLICATE_REF`, `VALIDATION_ERROR`) roll back to the savepoint and are returned in `rejectedRows`. **No automatic merging is ever performed.**

## 4. Multilingual column mapping

The Import Data interface uses the mapping workflow for UTF-8 CSV, the first worksheet of an XLSX workbook, and JSON batches exported from databases. All endpoints below require an Admin or Superadmin account.

| Endpoint | Request |
|---|---|
| `POST /api/v1/identities/import/preview` | Multipart `file` and optional `headerRow`. Use the one-based CSV record start line or worksheet row number. Use `0` when data starts without headers. |
| `POST /api/v1/identities/import` | Multipart `file` and optional `mapping` JSON. Without `mapping`, the endpoint uses the existing import parser. |
| `POST /api/v1/identities/import/records/preview` | JSON `columns` and `rows` arrays. Row arrays follow the column order used by the database query. |
| `POST /api/v1/identities/import/records` | The same JSON source plus the approved `mapping` object. |

For a database export, preserve the query result order with positional rows. Empty and duplicate column labels are supported. The browser accepts JSON exports up to 95 KB. For larger batches use CSV or split the query result into batches.

```json
{
  "columns": ["matricule", "Nom et prénom", "ឈ្មោះហៅក្រៅ"],
  "rows": [["AB-12", "Léa Bernard", "លីលី"]]
}
```

The preview returns the detected `headerRow`, layout `signature`, per-column samples and predictions, and the organization's saved templates for that layout. Submit `headerRow` and `signature` from the preview plus one `fields` entry per source column, in order. The available destinations are `ignore`, `name`, `khmer_name`, `latin_name`, `first_name`, `last_name`, `alternative_name`, `external_ref`, `date_of_birth`, and `gender`. An optional `templateName` saves the approved mapping when at least one row is committed. Reusing a name for the same layout updates that organization's template.

Only samples and headers reach the internal FastAPI service. The preview returns raw cosine similarities and a separate confidence level derived from validation thresholds. Review recommendations and resolve any unassigned columns before importing. Names are validated and persisted by actual script on each row. Khmer and Latin forms with a recognizable boundary are stored individually along with the original combined form where it fits the name length limit. Given and family name parts follow the source column order. Duplicate checks and row-level rejection use the existing identity import transaction.
