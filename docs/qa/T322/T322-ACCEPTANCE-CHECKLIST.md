# T322 Week 5 acceptance checklist

The P0 gate requires all mandatory workflows, including their integrated browser and persistence paths. Each evidence ID below resolves to a final case with its preconditions, procedure, expected and actual result, timestamp and commit. [Case ledger](evidence/week5-20261227/cases.csv) · [Attempt history](evidence/week5-20261227/executions.csv)

| Criterion | Criticality | Trace and coverage | Final status |
|---|---|---|---|
| Reproducible local baseline and isolated execution | P0 | ENV-01–05, DB-live, DB-isolated. Original and disposable projects healthy; six matching migrations. [Environment and versions](T322-TEST-RESULTS.md) | PASS |
| Working login, logout, refresh and expiry | P0 | AUTH-01–08, AUTH-03-UI, RBAC-30/33, UI-01/14. Root login works; direct /login fails. | FAIL |
| Enforce role and trust boundaries | P0 | RBAC-16–34, SEC-03–05. Four-role mutation matrices passed. Signing configuration, two unguarded routes and role-assignment ceiling remain open. [Security findings](T322-RELEASE-BLOCKERS.md) | FAIL |
| Organization separation and Viewer redaction | P0 | ID-11/13, RBAC-31/32, SR-15/16, SEC-02. Identity reads and search passed. Staff reads lack the organization predicate. | FAIL |
| Backend identity lifecycle, immutable reference and restart persistence | P0 | ID-01–15, DUP-04, DB-post, SEC-01. Khmer-only and bilingual records created; archive/restore and soft deletion persisted. | PASS |
| Browser create, read and edit | P0 | UI-03/04/07/09. Creation and read succeeded; no edit action available at Admin detail. | FAIL |
| Intelligent integrated search | P0 | SR-01–17 and UI-05/06. Exact, fuzzy, pagination, ranking and outage fallback have runtime evidence. Dictionary-backed cross-script search failed and the records UI filters locally. | FAIL |
| NLP contract and reliable comparison | P0 | AI-01–10/12, SPEC-NLP. Public dictionary pair fails; a missing upstream route maps to 400. | FAIL |
| Candidate generation, retrieval and durable human review | P0 | DUP-01–06, DB-review, UI-10. Counts unchanged, shared list missing, resolution lost on reopening. [Browser evidence](evidence/week5-20261227/UI-10-scan.png) | FAIL |
| Distinct records retained on create/update | P0 | DUP-04 found all six UUIDs after duplicate creation, edit and soft deletion. General review-to-non-merge guarantee awaits a durable decision path. | PASS |
| Immutable review history and non-merge through a saved decision | P0 | DUP-06 blocked by absent candidate/review endpoints and DB-review failure. | BLOCKED |
| Approved model and operational thresholds | P0 | AI-08/09/11, REG-10/11 and DUP-03. Implemented boundaries measured. No approved operational cutoff. [Metrics](evidence/week5-20261227/model-metrics.csv) | BLOCKED |
| Accurate role-aware browser feedback | P0 | RBAC-07/09, UI-02/08/13–15 (restricted-role replays are grouped under RBAC-07/09). Misleading confidence and verification controls remain. | FAIL |
| Automated regression and release evidence | Gate support | REG-01–11, SPEC-PUB/NLP, SWAG-PUB/NLP, DB-pre, AUDIT-01. Backend and NLP suites passed. Full web verification and current advisory data are blocked. Legacy SQL test is stale. [Regression log](evidence/week5-20261227/regression.log) | BLOCKED |
| CSV import acceptance | Later gate | SCOPE-01. Explicit Week 5 exclusion. | DEFERRED |
| Document scanning and OCR | Later scope | SCOPE-02. Explicit later functionality. | DEFERRED |
