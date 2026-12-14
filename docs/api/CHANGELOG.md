# K-ID API contract changelog

## 1.1.0-draft — 2026-12-14
- Aligns the public `CompareResult.method` enum and internal `NlpResult.method` enum with the real NLP output by adding `hybrid-xgboost` (resolves DEF-012; team approval still required).
- Documents the internal `dictionaryEntry` object shape returned by FastAPI.
- Implements the public success/error envelopes for `POST /api/v1/names/compare`, including stable `NLP_BAD_RESPONSE`, `NLP_UNAVAILABLE` and `NLP_TIMEOUT` codes.
- `confidenceLevel` and `thresholdVersion` remain `null` until numeric thresholds are approved and normalized evidence is exposed.

## 1.0.0-draft — 2026-12-03
- Initial T291 target contract based on 35 PM-approved questionnaire decisions and conflict resolution B.
- Defines NestJS public API, internal FastAPI boundary, authentication, records, matching, reviews, audit, settings and health.
- Adds OpenAPI 3.0.3 specification and static compatibility report.
- Records P0/P1/P2 priorities and proposed T6 amendments; no existing source files changed.
- Team approval, live commit verification, threshold calibration and runtime tests pending.

Future changes: update Markdown and YAML together; record date, owner, reason, compatibility impact and approval. Breaking changes require team approval and a new API version.
