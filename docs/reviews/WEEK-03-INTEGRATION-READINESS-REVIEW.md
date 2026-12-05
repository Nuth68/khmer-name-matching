# T299 — Week 3 integration-readiness review

**Project:** Khmer Intelligent Identity Resolution Platform (K-ID)  
**Meeting date:** 2026-12-05  
**Chair / accountable owner:** SOKHOM PANHA  
**Decision:** CONDITIONAL GO — Week 4 integration development  
**Next review:** 2026-12-09  
**Target critical-action resolution:** 2026-12-11, subject to readiness

## 1. Meeting record

Attendance and decisions are reported by the project manager: SOKHOM PANHA, PRAVE VINUTH, SOTH PICHPANHA, THOU LAIHENG and YI MONIROM attended. Individual signatures and original meeting notes were not supplied. This record captures the reported outcome, not independently witnessed proceedings.

Schedule history: 2026-12-07 → 2026-12-04; actual meeting 2026-12-05, one day after the revised checkpoint and before Week 4. The tracker due date was previously reported as December 7; reconcile the tracker separately without silently changing deadlines.

## 2. Decision and approved integration path

The team approved T290 architecture and T291 API contract; the database design is conditionally approved pending alignment. Begin Week 4 integration on December 7 while resolving the actions below. This is not full integration acceptance or deployment authorization.

```mermaid
flowchart LR
    R[React] --> N[NestJS public API]
    N --> P[Internal FastAPI NLP]
    N --> D[(PostgreSQL)]
```

React calls NestJS, not Python directly. NestJS owns application authorization, persistence and audit policy. Python provides name normalization and matching. Preserve `POST /api/v1/names/compare` with `firstName` and `secondName`; public responses follow the versioned contract. No automatic merging; similarity is not identity proof. Use fictional or properly authorized data only; no real multi-organization deployment until isolation and privacy requirements are satisfied.

## 3. Evidence review: T290–T298

Baseline: supplied latest `khmer-name-matching.zip`, static inspection on December 5. Links are relative to this document in the repository. Task labels follow the supplied project context. Evidence availability does not establish tracker completion or runtime success.

| Task | Evidence | Readiness / finding |
|---|---|---|
| T290 — Confirm API architecture | [ADR-001](../architecture/ADR-001-main-api-architecture.md) | Approved by team; implementation pending. |
| T291 — Finalize API contract | [Contract v1](../api/API-CONTRACT-v1.md), [OpenAPI](../api/openapi-v1.yaml), [compatibility report](../api/API-COMPATIBILITY-REPORT.md), [changelog](../api/CHANGELOG.md) | Approved at meeting as reported; repository still labels contract draft. Update approval records and validate specification. |
| T292 — Verify existing demonstrations | [UI test cases](../../test/T33_UI_manual_test_cases.md), [API test cases](../../test/T33_API_manual_test_cases.md) | Supporting test plans exist; actual demonstration execution/sign-off not verified. |
| T293 — Finalize database design | [Reviewed design (T293/T305)](../database/identity-records-schema.md), [SQL](../database/identity-records-schema.sql) | Conditional. Reviewed design includes organizations and append-only review decisions; no applied migration established. |
| T294 — Prepare frontend API adapter | [Vite config](../../web/vite.config.ts), [comparison page](../../web/src/pages/matching/NameComparisonPage.tsx) | Proxy still targets Python port 8000; no dedicated adapter identified in inspected source paths. Integration not verified. |
| T295 — Prepare backend integration path | [Controller](../../backend/src/app.controller.ts), [bootstrap](../../backend/src/main.ts) | Root greeting controller exists; target application endpoints not established. |
| T296 — Align Python responses | [API](../../matching-algorithm/api_server.py), [schemas](../../matching-algorithm/schemas.py) | Versioned comparison route and request fields exist; public envelope and target evidence fields require alignment. |
| T297 — Choose Khmer–Latin improvement | [Preliminary evaluation](../../test/T35_preliminary_evaluation.md), [algorithm](../../matching-algorithm/name_similarity.py) | Coverage gap evidenced; specific selected improvement and its acceptance not verified. |
| T298 — Prepare integration tests and baseline dataset | [Baseline report](../../test/T34_baseline/T34_baseline_report.md), [results](../../test/T34_baseline/T34_baseline_results.csv), [algorithm test cases](../../test/T33_Algorithm_manual_test_cases.md) | Baseline and test plans exist; end-to-end execution not verified. |

Related evidence: [T7 scope agreement](../agreements/SCOPE-AND-API-AGREEMENT.md), [security requirements](../security/SECURITY_REQUIREMENTS.md).

## 4. Contract and schema readiness

The approved target contract is version 1.0.0-draft in the snapshot. Public responses use `success`, `data` or `error`, with pagination metadata where applicable. Python currently returns nullable `score`, `explanation`, `distance`, `maxLength`, `method`, `matchedVariant`, `variantType`, and `dictionaryEntry`. Its method enum is `levenshtein`, `dictionary-assisted`, `unavailable`. Do not fabricate normalized names, classification or scores when unavailable. Align public mapping and validation before acceptance.

The latest reviewed database design is more advanced than the earlier compatibility report: it includes an organization boundary and append-only review decisions. Remaining alignment includes role mapping (Operator versus approved three roles), organization boundary versus single-dataset MVP, province (deferred in design versus optional in contract), identifiers, account/session lifecycle and migration verification. Preserve security protections while reconciling these differences; do not remove tenant isolation silently.

## 5. QA evidence and limitations

T35 reports 741 evaluation rows at threshold 80: precision 81.22%, recall 67.74%, F1 73.87%, accuracy excluding unavailable 76.79%, overall unavailable 38.55% (after excluding 12 uncertain rows), fictional Khmer–Latin unavailable 87.50%. Cross-script F1 is based on only six binary-evaluated rows. These are preliminary benchmark results, not production accuracy or approved thresholds. No new runtime tests were performed for these minutes.

## 6. Blocking action register

All nine owners were confirmed by the PM. Status at review: open unless closure evidence is subsequently recorded. December 9 is the next checkpoint for every action; December 11 is the shared target for critical resolution, subject to dependencies. Individual task deadlines are not changed.

| ID | Action | Accountable owner | Closure evidence |
|---|---|---|---|
| B01 | Update T291/T7 approval records; validate OpenAPI and confirm T292 demonstration evidence | SOKHOM PANHA | Dated approval records, validation output, demonstration evidence or documented gap |
| B02 | Implement NestJS integration endpoints and dependency handling | SOTH PICHPANHA | Running versioned comparison path, validation and failure handling tests |
| B03 | Align PostgreSQL design and migrations with contract | SOTH PICHPANHA | Reviewed mapping, constraints and successful migration/test evidence |
| B04 | Connect React to NestJS | PRAVE VINUTH | API adapter, corrected proxy, null/error rendering and working demo |
| B05 | Improve Khmer–Latin coverage; record selected T297 approach | THOU LAIHENG | Documented approach and repeatable before/after evaluation |
| B06 | Align NLP response fields and unavailable behavior | THOU LAIHENG | Schema mapping agreed with backend and contract tests |
| B07 | Reconcile security requirements with architecture and contract | SOKHOM PANHA | Reviewed amendments preserving privacy and access controls |
| B08 | Validate similarity thresholds | YI MONIROM | Dataset results, false-positive/negative analysis and recommended thresholds |
| B09 | Execute end-to-end integration tests and verify T298 evidence | YI MONIROM | Test results covering success, unavailable NLP, permissions and human review |

## 7. Week 4 review and acceptance gates

- December 7: begin integration development using approved path and contract.
- December 8: report progress and new blockers.
- December 9: review all nine actions, evidence, dependencies and revised forecasts; record continuation or escalation decision.
- December 11: target critical blocker resolution and integration testing, subject to readiness.

Full integration acceptance requires a working React → NestJS → FastAPI path, verified PostgreSQL migrations, contract-compatible responses, authorization and privacy checks, human review without automatic merge, and documented integration test results. Unavailable comparisons must remain explicit. Any unmet gate remains open with a named owner.

## 8. Sign-off and T299 completion

| Member | Attendance | Decision record |
|---|---|---|
| SOKHOM PANHA | Reported present | Conditional GO reported by PM |
| PRAVE VINUTH | Reported present | Team decision reported by PM |
| SOTH PICHPANHA | Reported present | Team decision reported by PM |
| THOU LAIHENG | Reported present | Team decision reported by PM |
| YI MONIROM | Reported present | Team decision reported by PM |

T299 minutes contain a dated integration decision, linked evidence, named blocking actions and next review point. Publish this record and link it in the tracker after confirming it accurately reflects the meeting. Missing task-specific evidence is explicitly identified above; T299 completion does not imply T290–T298 implementation completion or blocker closure. Live GitHub commit, individual signatures and tracker updates are not independently verified.
