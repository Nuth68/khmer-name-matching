# Identity Records API — W5-01 (T315 + T316)

**Status:** Implemented in `backend/src/integration/identities.controller.ts`
**Owner:** SOTH PICHPANHA
**Scope:** NestJS API over PostgreSQL. React calls NestJS only; PostgreSQL is never exposed.

All routes are under `/api/v1/identities`. Responses use the project envelope:
success `{ "success": true, "data": ... }`, lists add `meta`, and errors use
`{ "success": false, "error": { "code", "message", "details" } }`.

## Access policy

| Operation | Roles |
|---|---|
| List, search, workspace, detail | Any active authenticated role (`SUPERADMIN`, `ADMIN`, `REVIEWER`, `VIEWER`) |
| Create, update, archive/delete, restore, bulk delete, export | `SUPERADMIN`, `ADMIN` |

Additional read rules:

- Every query is scoped to the caller's `organization_id`.
- `VIEWER` responses expose the external reference and names, but only the
  **birth year** and no gender.
- `REVIEWER`, `ADMIN` and `SUPERADMIN` see the permitted full record.
- Archived records (`status = inactive`) are visible only to
  `ADMIN`/`SUPERADMIN`. Other roles receive `404` for a single archived record
  and cannot filter for `status=inactive`.

## Endpoints

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/v1/identities` | Paginated list with optional name/reference search |
| `GET` | `/api/v1/identities/workspace` | Same contract, bounded default of 100 for workspace screens |
| `GET` | `/api/v1/identities/search` | Ranked intelligent search (see `IDENTITY-SEARCH-API.md`) |
| `GET` | `/api/v1/identities/{id}` | Record detail by UUID or external reference |
| `POST` | `/api/v1/identities` | Create a record (`201`) |
| `PATCH` | `/api/v1/identities/{id}` | Update names and/or optional demographics |
| `DELETE` | `/api/v1/identities/{id}` | Soft delete / archive |
| `POST` | `/api/v1/identities/{id}/archive` | Explicit archive alias (`200`) |
| `POST` | `/api/v1/identities/{id}/restore` | Restore an archived record (`200`) |
| `POST` | `/api/v1/identities/bulk-delete` | Soft delete a JSON selection (`200`) |
| `POST` | `/api/v1/identities/export` | Export a selection as CSV (`200`) |

`{id}` accepts a UUID or a 1–64 character external reference matching
`^[A-Za-z0-9._:-]+$`. Invalid identifiers return `400`.

## List and search

The parameters below apply to the paginated list. `/search` instead ranks exact
and fuzzy Khmer/Latin matches with the internal NLP service; its additional
filters (`script`, `minScore`, `mode`) and ranking rules are documented in
`IDENTITY-SEARCH-API.md`.

Query parameters:

| Parameter | Rules |
|---|---|
| `q` | Optional. NFC, trimmed, whitespace-collapsed and case-folded; max 150 code points; control characters rejected. Khmer combining marks are preserved. |
| `page` | Optional positive integer, default `1`. |
| `limit` | Optional integer `1–100`, default `20` (`100` for `/workspace`). |
| `status` | Optional `active`, `review`, `merged` or `inactive`. `inactive` requires Admin. |

When `status` is omitted, archived records are excluded. Unknown parameters and
out-of-range values are rejected before any SQL runs.

`q` matches the record UUID, the external reference (case-insensitive) or any
Khmer/Latin name using the stored normalized form. Results use the stable order
`created_at DESC, id ASC`.

```json
{
  "success": true,
  "data": [
    {
      "id": "33333333-3333-4333-8333-333333333331",
      "external_ref": "STU-0001",
      "status": "active",
      "date_of_birth": "2003-05-15",
      "gender": "female",
      "created_at": "2026-01-01T00:00:00.000Z",
      "updated_at": "2026-01-02T00:00:00.000Z",
      "khmer_name": "សុខ ដារ៉ា",
      "latin_name": "Sok Dara"
    }
  ],
  "meta": { "page": 1, "limit": 20, "total": 1, "totalPages": 1 }
}
```

## Create

```http
POST /api/v1/identities
Authorization: Bearer <admin access token>
Content-Type: application/json

{ "khmer_name": "សុខ ដារ៉ា", "latin_name": "Sok Dara", "date_of_birth": "2003-05-15", "gender": "female" }
```

- Allowed fields only: `khmer_name`, `latin_name`, `date_of_birth`, `gender`.
- `khmer_name` is required, must contain Khmer script and is 1–150 code points.
- Optional names are 1–150 code points with no markup or control characters.
- `date_of_birth` is `YYYY-MM-DD`, not in the future and within 120 years.
- `gender` is `male`, `female`, `other` or `unknown` (empty means null).
- The server generates the immutable external reference `KID-<uuid>`.
- Response is `201` with the created record.

## Detail

`GET /api/v1/identities/{id}` returns one organization-scoped record or `404`.
Viewer redaction is applied as described above.

## Update

`PATCH /api/v1/identities/{id}` accepts any subset of the create fields; an empty
body is rejected. Optional fields can be cleared with `""`; `khmer_name` can be
changed but not cleared. The update runs in one transaction: the record row is
locked, merged values are revalidated with the import rules, record fields are
updated, the primary Khmer and transliteration Latin name rows are updated or
created, and the updated record is returned. Missing records return `404` and
the transaction is rolled back.

## Delete, archive and restore

There is **no permanent delete endpoint**. `DELETE /{id}`, `POST /{id}/archive`
and `bulk-delete` set `status = 'inactive'`; the record and its name history
remain in PostgreSQL. The operation is idempotent and returns the record ID,
external reference and `status: "inactive"`.

`POST /{id}/restore` sets an archived record back to `active`. Restoring a record
that is not archived returns `409`; a missing record returns `404`.

## Errors

| Status | Code | Example |
|---|---|---|
| `400` | `VALIDATION_ERROR` | Unknown field, invalid identifier, bad page/limit, bad name/date/gender |
| `401` | `UNAUTHENTICATED` | Missing or expired bearer token |
| `403` | `FORBIDDEN` | Viewer/Reviewer mutation, non-admin archived filter |
| `404` | `NOT_FOUND` | Missing record, or archived record for a non-admin |
| `409` | `CONFLICT` | Restoring a record that is not archived |
| `500` | `INTERNAL_ERROR` | Unexpected database/application failure |

## Reproducing with fictional data

1. Apply migrations and load the fictional fixture:
   ```bash
   cd backend
   npm run db:migrate
   psql -v ON_ERROR_STOP=1 -f test/fixtures/fictional-identity-records.sql
   ```
2. Start the API (`npm run start:dev`) and sign in as a seeded Admin/Viewer.
3. List and search:
   ```bash
   curl -H "Authorization: Bearer $TOKEN" \
     "http://localhost:3000/api/v1/identities?q=sok&page=1&limit=10"
   ```
4. Detail, update, archive and restore:
   ```bash
   curl -H "Authorization: Bearer $TOKEN" \
     http://localhost:3000/api/v1/identities/STU-0001
   curl -X PATCH -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
     -d '{"latin_name":"Sok Dara"}' \
     http://localhost:3000/api/v1/identities/STU-0001
   curl -X DELETE -H "Authorization: Bearer $TOKEN" \
     http://localhost:3000/api/v1/identities/STU-0001
   curl -X POST -H "Authorization: Bearer $TOKEN" \
     http://localhost:3000/api/v1/identities/STU-0001/restore
   ```

Search/CRUD candidate fixtures are also listed in
`data/samples/crud_search_candidate_fixtures.json` (`FIX-T320-*` records).

## Tests

```bash
cd backend
npm test        # controller and input-rule unit tests
npm run test:e2e  # HTTP routing, guard and error-envelope contract
```
