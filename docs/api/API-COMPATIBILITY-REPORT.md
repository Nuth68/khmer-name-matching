# T291 — API compatibility report

Date: 2026-12-03 | Static inspection only | Target draft 1.0.0

Baseline: supplied `khmer-name-matching.zip`, `ADR-001-main-api-architecture.md`, project context and 35 questionnaire decisions plus conflict resolution B. Live commit not confirmed. Status refers to inspected source, not runtime results.

| Area | Status | Evidence and required action | Owner |
|---|---|---|---|
| React routing | Conflict | `web/vite.config.ts` proxies /api to port 8000; change to NestJS 3000 (T294). | PRAVE VINUTH |
| React comparison | Partial | `web/src/pages/matching/NameComparisonPage.tsx` lines 269, 489, 513 use local compareNames; replace with API adapter and null-safe rendering. | PRAVE VINUTH |
| React records | Partial | `web/src/types/identity.ts` includes phone/docId/docType, accuracy and mandatory Latin/DOB; align with minimal role-projected DTO. | PRAVE VINUTH |
| NestJS API | Missing | `backend/src/app.controller.ts` root GET only; `app.module.ts` registers AppController/AppService and Observe. Add modules, guards, validation, envelopes, DB and Python client (T295). | SOTH PICHPANHA |
| Swagger | Partial | `backend/src/main.ts`, `backend/src/swagger.ts` provide setup; target contract routes not implemented. | SOTH PICHPANHA |
| Python route/request | Compatible | `matching-algorithm/api_server.py`, `schemas.py`: versioned POST and firstName/secondName; legacy route exists. | THOU LAIHENG |
| Python validation | Partial | 1000 character maximum, accepts empty strings, 16384-byte body limit, 400/413 errors; public NestJS must enforce 150 code points and reject empty/unsupported input. | SOTH PICHPANHA / THOU LAIHENG |
| NLP score | Partial | Nullable integer 0–100; methods levenshtein/dictionary-assisted/unavailable. Cross-script only exact Khmer dictionary entries per endpoint description. General cross-script coverage not demonstrated; no fabricated normalized values or confidence. | THOU LAIHENG |
| Explainability | Partial | Python returns explanation, distance, maxLength, matchedVariant, variantType, dictionaryEntry; no normalized names or threshold band in response schema. | THOU LAIHENG / SOTH PICHPANHA |
| Health | Partial | Python GET /api/health returns status ok only; dependency readiness not demonstrated. | SOTH PICHPANHA / THOU LAIHENG |
| Identity storage | Partial | `docs/database/identity-records-schema.sql` is a design sketch, not applied migration; UUID, optional external_ref, separate names/attributes, DOB/gender/timestamps. Add generated immutable reference, required primary Khmer name, province projection, archive/restore semantics, duplicate check status. | SOTH PICHPANHA (T21/T293) |
| Candidate storage | Partial | SQL has identity_match_candidates, unordered unique pair index for pending/review, score and reason; lacks approved assignment/version/history model. Existing merged status not exposed. | SOTH PICHPANHA |
| Review history | Partial | SQL name_comparison_results has decision/reviewed_by/reviewed_at but no append-only decision chain or required justification constraint. | SOTH PICHPANHA |
| Auth/RBAC/session | Missing | No corresponding modules in inspected NestJS source; no user/session tables in SQL sketch. | SOTH PICHPANHA |
| Audit/settings | Missing | No audit or threshold version tables in SQL sketch; no endpoints in NestJS. | SOTH PICHPANHA |
| Search/pagination | Missing | No application search controllers in inspected backend; query strategy and performance not verified. | SOTH PICHPANHA |
| Threshold calibration | Unverified | No approved numeric thresholds or executed evaluation established by this inspection. | THOU LAIHENG / YI MONIROM |
| Runtime/security tests | Unverified | No tests executed; no claim of deployment readiness. | YI MONIROM / team |

## Proposed security amendments (not edits to T6)
Source: `docs/security/SECURITY_REQUIREMENTS.md` v1.0, proposed status.

| Existing requirement | Target resolution |
|---|---|
| FastAPI application API | NestJS public API; Python internal NLP only (ADR-001). |
| Operator role | Three roles only; no Operator permission mapping without team approval. |
| PR-09 organization isolation | Single authorized dataset MVP; multi-organization use prohibited until isolation implemented. Do not remove protection for real deployment. |
| Section 4.3 name_a/name_b and 422 | firstName/secondName, 400 validation, 413 body limit; actual Python already uses 400/413. |
| Human-approved merge and merge audit | No merge endpoint in MVP; preserve original records and review history. |
| Import/export and API keys | Not part of approved contract; if later added, retain security controls and audit requirements. |
| Organization ID in audit | No tenant ID required in single-dataset MVP; request ID retained. |
| Privacy, 150-code-point validation, secure storage, RBAC, retention, secret handling, unauthorized access audit | Preserve compatible controls. |

## Open decisions and release gates
- PM: obtain all five approvals, reconcile T6 amendments and confirm scope with T7; no real institutional data until retention, authorization and isolation requirements are satisfied.
- Backend: confirm route names, enum mapping, reference generation, case revision after evidence changes, archive behavior, session bootstrap/CSRF, rate limits, query allowlists and database migrations.
- NLP/QA: confirm mixed-script and unknown dictionary behavior, normalized evidence availability, numeric thresholds and performance; record actual test outcomes.
- Frontend: confirm DTO projections and integration path; remove mock assumptions.
- All: verify ZIP against current Git commit, run integration/security tests, commit documents together. No repository or tracker modifications made.
