# T322 Week 5 acceptance record

**QA recommendation: NO-GO. PM decision: pending.**

| Field | Record |
|---|---|
| Project | Khmer Intelligent Identity Resolution Platform (K-ID) |
| Team | Wait Until Tomorrow |
| Gate | T322 — Week 5 Identity, Search and Duplicate Detection, P0 |
| Dependency | T321 QA execution and regression baseline |
| QA record date | 27 December 2026, Asia/Phnom_Penh |
| Branch and baseline | sokhompanha at 88c94b1cd4e5467381b48fda157f70a9752ab3dd |
| PM and QA lead | SOKHOM PANHA |
| Product acceptance date | Pending PM decision |

## Decision basis

The API created, retrieved, updated, archived, restored and soft-deleted disposable identities. PostgreSQL retained the edited value after a backend restart. The role matrices confirmed server-side denials on ordinary restricted identity writes. All 111 backend unit tests, 13 backend e2e tests and eight NLP unit tests passed.

Three mandatory workflows prevent acceptance. The records screen filters locally and misses an API-ranked spelling variant. A known dictionary match succeeds inside FastAPI but fails with 502 through NestJS. A browser duplicate scan produces candidates, but no shared candidate or review is saved. A human resolution disappears after navigating away.

Authorization also remains a release blocker. The existing deployment uses the fallback signing configuration, staff read queries lack organization scoping, and role assignment has no actor-role ceiling in the reviewed service. Anonymous comparison and detailed health requests succeeded. Identity-domain tenant checks passed. The [blocker register](T322-RELEASE-BLOCKERS.md) distinguishes live results from source findings.

| Total distinct | Passed | Failed | Blocked | Not run | Deferred | Adjusted pass rate |
|---:|---:|---:|---:|---:|---:|---:|
| 139 | 104 | 23 | 6 | 4 | 2 | 81.89% (104/127) |

QA completed the local execution and documented outstanding checks. Six invalid attempts remain in the attempt history and are excluded from distinct outcomes. The frontend dependency gap prevented a clean full suite, typecheck and production rebuild. Current advisory data and an approved operational cutoff were unavailable. Four historical RBAC IDs have no recoverable definition or evidence. CSV import acceptance is deferred; document scanning and OCR are later scope.

The subsequent live-account matrix confirmed all four operator-provided profiles and their expected staff-list permissions through the original gateway. See RBAC-34, executions 145–148.

## Evidence index

- [Acceptance checklist](T322-ACCEPTANCE-CHECKLIST.md), [test results and reproduction steps](T322-TEST-RESULTS.md), and [release blockers and T321 disposition](T322-RELEASE-BLOCKERS.md).
- [Distinct cases](evidence/week5-20261227/cases.csv), [sanitized execution observations](evidence/week5-20261227/executions.csv), and [regression commands and exits](evidence/week5-20261227/regression.log).
- [Original manual inventory](evidence/week5-20261227/manual-inventory.csv) and [reviewed manual panels](evidence/week5-20261227/RBAC-01-11-manual-panels.jpg). All 15 original PNGs were preserved locally.
- [New-record detail](evidence/week5-20261227/UI-08-detail.png), [duplicate scan](evidence/week5-20261227/UI-10-scan.png), and [model metrics by dataset and threshold](evidence/week5-20261227/model-metrics.csv).

The disposable containers, network and new volume were removed. The existing backend, gateway, database and NLP services remained healthy. Application source, repository history, GitHub and GICITC were unchanged.

## PM review

| Item | Status |
|---|---|
| Reviewer | SOKHOM PANHA |
| Review and decision | PENDING |
| Signature and approval date | Pending explicit PM action |
| Requested action | Review the NO-GO recommendation, assign blocker owners, determine the authorized role/tenant boundaries with the team, and request an integrated retest on the corrected build. Record threshold approval separately with the NLP owner. |
