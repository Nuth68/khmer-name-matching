# T321 Defect Register

| ID | Severity | Defect / expected vs actual | Evidence | Responsible task / owner | Status |
|---|---|---|---|---|---|
| T321-D01 | Critical | Authentication, authorization and role enforcement are required by the contract; no auth module/guard is present and README states the stack has no authentication. | `backend/src/app.module.ts`, README | T340/T341/T342 — SOTH PICHPANHA | Open |
| T321-D02 | High | NestJS expects FastAPI `POST /api/v1/names/compare`; FastAPI exposes `POST /api/compare`. The normal integrated comparison path therefore cannot connect without routing/adaptation. | `backend/src/nlp/nlp.service.ts`, `matching-algorithm/api_server.py` | T374/T348 — THOU LAIHENG / SOTH PICHPANHA | Open |
| T321-D03 | High | P0 identity CRUD/search/duplicate persistence endpoints are required; only read-only identity listing is implemented. | `backend/src/integration/identities.controller.ts`; static evidence | T315/T373/T319/T324 — SOTH PICHPANHA | Open |
| T321-D04 | High | Frontend identity and duplicate screens use hard-coded fixture arrays, so UI success cannot prove stored-record integration. | `web/src/components/records/RecordsPage.tsx`, `web/src/pages/matching/DuplicateDetectionPage.tsx` | T325 — PRAVE VINUTH | Open |
| T321-D05 | Medium | Existing Python suite has 4 assertion failures and 1 import error. The trained-model probe is blocked because declared ML packages are absent; fallback output must not be reported as XGBoost performance. | Latest run `algorithm-unittest.log`, `model-runtime` result | T374/T348 — THOU LAIHENG | Open / environment-dependent |

Required regression tests: authenticated role matrix, endpoint contract smoke
test through NestJS→FastAPI, CRUD/search persistence test, duplicate review
non-merge invariant, and model-environment test with declared dependencies.
