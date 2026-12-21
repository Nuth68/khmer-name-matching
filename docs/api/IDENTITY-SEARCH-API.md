# Identity Intelligent Search API — W5-03

**Status:** Implemented in `backend/src/integration/identity-search.service.ts`
**Owner:** SOTH PICHPANHA
**Route:** `GET /api/v1/identities/search`

This route ranks identity records using exact matching plus Khmer/Latin fuzzy
matching from the internal NLP service. The simple substring list remains
`GET /api/v1/identities?q=...` (see `IDENTITY-RECORDS-API.md`).

## Access

- Requires an active bearer access token (`JwtAuthGuard`).
- Every query is scoped to the caller's `organization_id`.
- `VIEWER` results show the birth year only and no gender.
- Archived records (`status = inactive`) are hidden unless the caller is
  `ADMIN`/`SUPERADMIN` and explicitly filters `status=inactive`.

## Query parameters

| Parameter | Rules |
|---|---|
| `q` | **Required.** NFC, trimmed, whitespace-collapsed, case-folded; max 150 code points; control characters rejected. Khmer marks are preserved. |
| `page` | Optional positive integer, default `1`. |
| `limit` | Optional integer `1–100`, default `20`. |
| `status` | Optional `active`, `review`, `merged`, `inactive`. `inactive` requires Admin. Default excludes archived records. |
| `script` | Optional `khmer`, `latin`, `mixed`. Narrows candidates to records having a name in that script. |
| `minScore` | Optional integer `0–100`, default `0`. Drops ranked results below the score. |
| `mode` | Optional `intelligent` (default) or `exact`. `exact` skips the NLP call. |

Unknown parameters and invalid values return `400` before any SQL runs.
Missing `q` returns `400`.

## Matching and ranking

1. **Exact matches** are always included first: record UUID, external reference
   (case-insensitive) or name normalized equality. They receive
   `match_score = 100`, `match_type = "exact"`, `match_method = "exact"`.
2. **Fuzzy candidates** are a bounded, deterministic set (at most 100 records
   per search) ordered by creation time descending and ID ascending.
3. Up to 50 unique candidate names are sent per internal
   `POST /api/duplicates/check` request. The best score for each record wins.
4. Match types classify the best name:
   - `khmer` / `latin` — query and name use the same script;
   - `cross_script` — Khmer query against Latin name or vice versa;
   - `mixed` / `unknown` for mixed or unsupported scripts;
   - `exact` for the exact stage.
5. Results are sorted by `match_score` descending, then external reference and
   record ID ascending. Pagination is applied **after** ranking.

The candidate pool is bounded, so `meta.truncated` reports whether more
authorized records existed than were evaluated. This is intentional: no
unbounded full-table scan and no unbounded NLP fan-out.

## Unavailable matching

The API never invents a fuzzy score:

- If the NLP service is unavailable, times out or returns a malformed response,
  the request still returns `200` with exact matches (if any) and
  `meta.matchingStatus = "unavailable"`.
- If every fuzzy comparison returns a `null` score, `matchingStatus` is also
  `unavailable` and `meta.unavailableComparisons` counts them.
- `matchingStatus = "not_requested"` means `mode=exact` or no candidate names
  needed comparison.
- `matchingStatus = "available"` means at least one usable score was produced.

## Response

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
      "latin_name": "Sok Dara",
      "match_score": 95,
      "match_type": "cross_script",
      "matched_name": "Sok Dara",
      "match_method": "hybrid-xgboost"
    }
  ],
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 1,
    "totalPages": 1,
    "mode": "intelligent",
    "matchingStatus": "available",
    "candidateLimit": 100,
    "candidatesEvaluated": 3,
    "unavailableComparisons": 0,
    "truncated": false
  }
}
```

## Errors

| Status | Code | Cause |
|---|---|---|
| `400` | `VALIDATION_ERROR` | Missing/invalid `q`, bad pagination, unknown parameter, invalid script/score/mode |
| `401` | `UNAUTHENTICATED` | Missing or expired access token |
| `403` | `FORBIDDEN` | Non-admin filtering archived records |
| `500` | `INTERNAL_ERROR` | Unexpected database failure |

NLP outages are not errors: they are reported through `meta.matchingStatus`.

## Tests

```bash
cd backend
npm test        # identity-search.service.spec.ts covers exact, fuzzy, cross-script,
                # filters, ranking, pagination, null scores and NLP outage
npm run test:e2e  # /search route delegation and access contract
```

## Reproducing against fictional fixtures

After migrations and the fictional seed (`backend/test/fixtures/fictional-identity-records.sql`):

```bash
curl -H "Authorization: Bearer $TOKEN" \
  "http://localhost:3000/api/v1/identities/search?q=sok&script=latin&minScore=50&page=1&limit=10"

# Exact-only mode works during an NLP outage:
curl -H "Authorization: Bearer $TOKEN" \
  "http://localhost:3000/api/v1/identities/search?q=STU-0001&mode=exact"
```
