# T300 — Week 3 Architecture, API Contract, and Readiness Review

**Project:** Khmer Intelligent Identity Resolution Platform (K-ID)  
**Task:** T300 — Week 3 architecture, API contract and readiness reviewed  
**Review Date:** 2026-12-07  
**Status:** **REVIEWED — CONDITIONAL GO (Week 4 Integration Development)**  
**Primary Review Basis:** `docs/reviews/WEEK-03-INTEGRATION-READINESS-REVIEW.md` (T299)

---

## 1. Executive Summary

Week 3 architecture, API contract, database design, and integration-readiness artifacts have been reviewed against the repository state as of **2026-12-07**:

- **Architecture (T290):** Approved (`React → NestJS → FastAPI & PostgreSQL`). Implementation is pending in `backend/` and `web/`.
- **API Contract (T291 / T7):** `K-ID API Contract v1` (`1.0.0-draft`), OpenAPI spec, compatibility report, and scope agreement are documented. Formal team sign-off and OpenAPI validation remain open under **B01**.
- **Readiness & QA (T298 / T299):** Conditional GO for Week 4 integration development is recorded in T299, with 9 blocking actions (**B01–B09**). T298 E2E integration test cases (`19` cases) and baseline comparison results are prepared; full E2E execution is blocked until **B02–B06** are implemented.

---

## 2. Reviewed Artifacts & Current Status

| Domain | Task | Artifact(s) | Review Outcome | Remaining Gap / Blocker |
|---|---|---|---|---|
| **Architecture** | T290 | `docs/architecture/ADR-001-main-api-architecture.md` | **Reviewed & Approved** | `backend/` still only has `GET /` (`AppController`); `web/vite.config.ts` still proxies `/api` to port `8000` (B02, B04). |
| **API Contract** | T291 | `docs/api/API-CONTRACT-v1.md`, `docs/api/openapi-v1.yaml`, `docs/api/API-COMPATIBILITY-REPORT.md`, `docs/api/CHANGELOG.md` | **Reviewed (Draft 1.0.0)** | Contract still labeled `1.0.0-draft`; formal 5-member approval and OpenAPI validation tracked in B01. |
| **Scope & Security** | T7 / T6 | `docs/agreements/SCOPE-AND-API-AGREEMENT.md`, `docs/security/SECURITY_REQUIREMENTS.md` | **Reviewed (Amendments Proposed)** | Reconcile T6 amendments (3-role RBAC, no auto-merge, single-dataset MVP boundary) under B07. |
| **Database Design** | T293 | `docs/database/identity-records-schema.md`, `docs/database/identity-records-schema.sql` | **Conditionally Approved** | Align role mapping, province/identifier details, and apply PostgreSQL migrations under B03. |
| **NLP & Evaluation** | T296 / T297 | `matching-algorithm/api_server.py`, `matching-algorithm/name_similarity.py`, `test/T35_preliminary_evaluation.md` | **Reviewed (Baseline Only)** | Khmer–Latin cross-script coverage gap (87.50% fictional unavailable) and response alignment tracked under B05, B06, B08. |
| **Integration QA** | T298 | `test/T298_E2E_integration_test_cases.md`, `test/T298_baseline_comparison_results.md` | **Prepared & Verified (Pre-Integration)** | Standalone Python tests (`14/14`) and NestJS greeting test (`1/1`) pass; E2E suite (`0/19`) blocked on B02–B06 (B09). |
| **Readiness Gate** | T299 | `docs/reviews/WEEK-03-INTEGRATION-READINESS-REVIEW.md` | **Reviewed (Conditional GO)** | Next checkpoint: **2026-12-09**; critical blocker target: **2026-12-11**. |

---

## 3. Key Decisions Confirmed

1. **Single Public API Boundary:** React communicates only with NestJS (`/api/v1/*`); NestJS owns PostgreSQL persistence, auth/RBAC, and audit logging, and calls FastAPI internally at `POST /api/v1/names/compare`.
2. **Explicit Unavailable Handling:** When cross-script matching is unsupported or FastAPI is unavailable, `score` remains `null` (or NestJS returns `503 NLP_UNAVAILABLE` / `PENDING` check on identity create) — never fabricated as `0`.
3. **Human-in-the-Loop Policy:** Similarity scores are review signals only; no automatic identity merging is permitted in the MVP.
4. **Synthetic Data Only:** All testing and development use synthetic/authorized data (`data/samples/fictional_pairs.csv`, `data/splits/test.csv`).

---

## 4. Week 4 Next Steps (Blocking Actions B01–B09)

- **B01 / B07 (SOKHOM PANHA):** Finalize T291/T7 approvals, validate `openapi-v1.yaml`, and reconcile T6 security amendments.
- **B02 / B03 (SOTH PICHPANHA):** Implement NestJS `/api/v1/*` endpoints, FastAPI client with 10s timeout/502/503/504 mapping, and apply PostgreSQL migrations.
- **B04 (PRAVE VINUTH):** Update `web/vite.config.ts` proxy to NestJS (`3000`) and replace local mock comparison with the API adapter.
- **B05 / B06 (THOU LAIHENG):** Deliver T297 Khmer–Latin improvement with before/after evaluation and align FastAPI response fields.
- **B08 / B09 (YI MONIROM):** Validate similarity thresholds and execute `test/T298_E2E_integration_test_cases.md` once B02–B06 land.
