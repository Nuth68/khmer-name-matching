# W4-07 — Name Matching API acceptance evidence

**Task:** W4-07 Complete Name Matching API  
**Owner:** SOTH PICHPANHA  
**Date:** 2026-12-14  
**Contract:** [`../api/API-CONTRACT-v1.md`](../api/API-CONTRACT-v1.md), [`../api/openapi-v1.yaml`](../api/openapi-v1.yaml)

## 1. Delivered surface

| Item | Location |
|---|---|
| Public endpoint `POST /api/v1/names/compare` | `backend/src/integration/names.controller.ts` |
| Request validation | `backend/src/integration/names.controller.ts` |
| Public `CompareResult` mapping | `backend/src/integration/compare-result.ts` |
| FastAPI client, timeout and retry | `backend/src/nlp/nlp.service.ts` |
| Standardized error envelope | `backend/src/http/api-exception.filter.ts` |
| React adapter for the envelope | `web/src/utils/nameSimilarity.ts` |
| Unit and HTTP contract tests | `backend/src/**/*.spec.ts`, `backend/test/names-compare.e2e-spec.ts` |
| End-to-end Compose check | `scripts/docker-acceptance.sh` |

## 2. Request contract

`POST /api/v1/names/compare` accepts exactly two fields:

```json
{
  "firstName": "សុខ ដារ៉ា",
  "secondName": "Sokh Dara"
}
```

Validation rules enforced before FastAPI is called:

| Rule | Result |
|---|---|
| Body must be a JSON object | 400 `VALIDATION_ERROR` |
| Only `firstName` and `secondName` allowed | 400 with per-field details |
| Both values must be strings | 400 with per-field details |
| Trim and collapse whitespace; 1–150 Unicode code points | 400 |
| At least one letter (rejects numeric-only/punctuation-only) | 400 |
| No control characters or `<`/`>` markup | 400 |
| Must contain Khmer or Latin letters | 400 |
| Oversized HTTP body | 413 `PAYLOAD_TOO_LARGE` |

Khmer combining marks are preserved (NFC normalization only), and mixed
Khmer/Latin names and legitimate punctuation (`O'Connor`, `Sok-Dara`) pass.

## 3. Success response

```json
{
  "success": true,
  "data": {
    "score": 100,
    "confidenceLevel": null,
    "comparisonType": "khmer_latin",
    "method": "dictionary-assisted",
    "explanation": "The Khmer name matches a known romanisation variant.",
    "details": {
      "normalizedFirstName": null,
      "normalizedSecondName": null,
      "matchedVariant": "Sok Dara",
      "variantType": "spelling-candidate",
      "distance": 0,
      "maxLength": 8
    },
    "thresholdVersion": null
  }
}
```

- `comparisonType` is derived from the submitted scripts only:
  `khmer_khmer`, `latin_latin`, `khmer_latin`, `mixed` or `unknown`.
- `confidenceLevel` and `thresholdVersion` are **null** because numeric
  thresholds are not approved. No band is invented.
- `normalizedFirstName`/`normalizedSecondName` stay **null** until FastAPI
  exposes normalized names.
- A null `score` means unavailable, never zero.
- The NLP explanation is passed through unchanged, so matching explanation
  support is preserved.

## 4. Error response

Every failure uses the approved envelope:

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Invalid comparison input.",
    "details": [
      { "field": "firstName", "message": "Name must not be empty." }
    ]
  }
}
```

| Condition | HTTP | Code |
|---|---|---|
| Invalid request/body | 400 | `VALIDATION_ERROR` |
| Upstream malformed payload/5xx | 502 | `NLP_BAD_RESPONSE` |
| NLP connection failure | 503 | `NLP_UNAVAILABLE` |
| NLP timeout | 504 | `NLP_TIMEOUT` |
| Unexpected NestJS failure | 500 | `INTERNAL_ERROR` |

Health responses keep the health envelope; PostgreSQL outage still returns 503
from `/api/v1/system/health` without the error envelope.

## 5. Timeout and retry behavior

- Each FastAPI attempt uses `AbortSignal.timeout(NLP_TIMEOUT_MS)` (default
  10,000 ms).
- At most **one retry** is attempted for transient failures:
  connection errors, timeouts and upstream `5xx`.
- Invalid input (`4xx`) is **not** retried.
- Invalid JSON or a malformed upstream schema maps to 502 without retry.
- Health checks do not retry, so dependency status stays fast.

## 6. Automated verification

Commands and results from the implementation workspace:

```bash
cd backend
npm run build        # PASS
npm test             # 9 files, 41 tests PASS
npm run test:e2e     # 2 files, 6 tests PASS
npm run lint         # PASS

cd ../web
npm run build        # PASS (Vite production build)
```

Coverage includes:

- valid Khmer/Latin and mixed-script inputs;
- missing, empty, non-string, oversized, numeric-only, markup, control-character
  and unsupported-script inputs;
- success envelope and field details;
- retry after upstream 503/connection failure;
- no retry for upstream 422;
- timeout -> 504 after one retry;
- malformed JSON/payload -> 502 without retry;
- NLP unavailable -> 503, timeout -> 504, bad response -> 502 at the HTTP layer.

## 7. Real FastAPI + Compose acceptance

The full stack acceptance (`scripts/docker-acceptance.sh`) verifies:

1. React build served by nginx;
2. nginx `/api` proxy reaches NestJS;
3. NestJS reaches PostgreSQL and FastAPI;
4. real Khmer/Latin comparison through React → NestJS → FastAPI returns the
   approved success envelope;
5. invalid input and unknown fields return `VALIDATION_ERROR` details;
6. stopping the `nlp` container produces a stable 502/503/504 error code, then
   NLP recovery returns healthy;
7. the persistence marker survives a database restart and a full
   `docker compose down`/`up`.

Result: **PASS** on 2026-12-14 (`bash scripts/docker-acceptance.sh`, exit 0).
The real FastAPI hop returned `score: 100`, `comparisonType: "khmer_latin"`,
`method: "dictionary-assisted"`, `confidenceLevel: null`; invalid input returned
HTTP 400 with `VALIDATION_ERROR` details; stopping `nlp` returned HTTP 503
`NLP_UNAVAILABLE`; starting it again restored `/api/v1/system/health`.

Captured output and persistence proof are in
[`W4-02-DOCKER-ACCEPTANCE-EVIDENCE.md`](./W4-02-DOCKER-ACCEPTANCE-EVIDENCE.md).

## 8. Contract amendments and limits

- The real NLP service returns `method: "hybrid-xgboost"`. The public and
  internal method enums were updated to include it (DEF-012). This amendment
  still needs formal team approval; no score is relabelled as Levenshtein.
- The internal `dictionaryEntry` schema now documents the object shape returned
  by FastAPI.
- Authentication/RBAC, rate limiting and comparison persistence remain later
  tasks. Ordinary comparisons are not persisted.
- Numeric similarity thresholds and confidence bands remain unapproved.
