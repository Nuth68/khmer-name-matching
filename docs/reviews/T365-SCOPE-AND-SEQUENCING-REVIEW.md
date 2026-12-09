# T365 — Scope and sequencing review

- Project: Khmer Intelligent Identity Resolution Platform (K-ID)
- Team: Wait Until Tomorrow
- Owner: SOKHOM PANHA, Project Manager
- Review date: 9 December 2026
- Task deadline: 11 December 2026
- Decision: GO for parallel development; retain contingency and acceptance gates.

## 1. Purpose

Protect the achievable MVP if Week 4 integration is blocked, without sacrificing comparison, identity records, human review, security or testing. Preserve approved deadlines unless changes are authorized.

## 2. Evidence and chronology

| Evidence | Finding | Evidence status |
|---|---|---|
| T298 — integration test preparation and baseline | Earlier report documented 0/19 full end-to-end cases executed; standalone tests and baseline evidence were available. | Verified repository document; not a fresh test run. |
| T299 — Week 3 readiness review | Conditional GO for integration development, with named blockers. | Verified original minutes and December 8 reassessment. |
| T304 — 7 December smoke test | Passed, according to the PM's confirmation on 9 December. | PM-reported; raw test logs not independently verified. |
| T308 — later integration checkpoint | React, NestJS, FastAPI and PostgreSQL integration testing succeeded, according to the PM's confirmation on 9 December. | PM-reported; exact execution date, revision and test logs not independently verified. |
| Updated GICITC descriptions and schedule | Parallel development approaches documented for 49 To Do tasks; four delayed task finish dates corrected. | Exported planning reports, not a live dependency audit. |

The original fallback rationale relies on T298, T299 and the PM-reported 7 December smoke test. T308 is subsequent confirmation, not evidence assumed to have been available on 7 December. The earlier tracker scheduled T308 for 10–11 December; the PM reports success already. Confirm the actual execution date and attach evidence at the scheduled checkpoint by 11 December. Do not infer that all 19 T298 cases passed.

### Read-only GitHub verification — 9 December 2026

Inspected `main` at [4d6263d](https://github.com/Nuth68/khmer-name-matching/commit/4d6263d4c9f4f590f54efc00b44de6e25cbbc052), merged on December 8 through PR #20. Reviewed:

- [T298 integration test cases](../../test/T298_E2E_integration_test_cases.md): all 19 cases listed as blocked as of December 7.
- [T299 original minutes](WEEK-03-INTEGRATION-READINESS-REVIEW.md): conditional GO for development, nine blocking actions and December 9 review / December 11 target.
- [T299 December 8 reassessment](T299-2026-12-08-READINESS-REASSESSMENT.md): full integration remained blocked in the documented snapshot. Reported baseline precision 81.22%, recall 67.74%, F1 73.87%, unavailable rate 38.55%; these are not new test results.

The inspected main tree did not identify a dedicated T304 or T308 evidence file. The December 7 commit af7a26c is titled “Execute end-to-end tests with fictional Khmer and Latin names”; a commit title alone does not establish a passing runtime result. PM-reported success may reflect local or subsequent work and does not supersede the recorded blocked results without dated evidence. No runtime tests were executed during this review. No repository or tracker changes were made.

## 3. Approved scope and sequencing

| Week | Requested window | Protected work | Key owners |
|---|---|---|---|
| W4 | 9–12 Dec | API contracts, database, authentication, comparison, Docker and core QA | All members; PM acceptance |
| W5 | 14–18 Dec | Identity CRUD, search, duplicate candidates, scoring and dataset preparation | Pichpanha, Vinuth, Monirom, Laiheng; PM QA |
| W6 | 21–25 Dec | Human review, audit logging, AI evaluation, core integration and stabilization | Pichpanha, Vinuth, Laiheng; PM QA; Monirom supports integration |
| W7 | 28 Dec–1 Jan 2027 | CSV import/export, data quality, dashboard, settings, final AI validation, integration, documentation and release | All members; PM final acceptance |

The exported board uses 11 December and 31 December for W4 and W7 finishes due to calendar restrictions. Requested planning deadlines remain 12 December and 1 January. T365 does not authorize further date or assignment changes.

## 4. Contingency if integration regresses

| Owner | Affected tasks | Independent fallback |
|---|---|---|
| SOKHOM PANHA | T367, T310, T321, T349, T384 | Clarify contracts early; prepare fixtures, permission tests and incremental QA; record blockers and acceptance decisions. |
| PRAVE VINUTH | T302, T317, T318, T325, T327 | Build against agreed JSON schemas and mock APIs; replace mocks with real NestJS responses before acceptance. |
| SOTH PICHPANHA | T368, T372, T340, T304, T315, T373, T326, T343 | Use local PostgreSQL and a stub NLP adapter; coordinate migrations, restore service connectivity and integrate progressively. |
| THOU LAIHENG | T306, T296, T319, T374, T350, T379 | Develop and evaluate independently against versioned datasets; retain baseline fallback, subject to acceptance criteria. |
| YI MONIROM | T341, T342, T320, T324, T369, T333–T335, T375 | Use role fixtures, local database, simulated scoring and fictional datasets; integrate real services when available. |

Do not automatically merge identities. Preserve mandatory human review, authorization, audit history and fictional or authorized data. No required final workflow may rely on mocks. If the candidate AI model fails evaluation, retain the baseline only if it meets the applicable acceptance requirements; otherwise record a release blocker.

## 5. Checkpoints and escalation

- T308: reconcile the reported successful run with dated test evidence by 11 December; verify real service boundaries and record remaining failures.
- T310/T313: verify Week 4 core QA and integration evidence before accepting the milestone.
- T321/T322: verify identity, search and duplicate detection.
- T349/T371/T330: verify core security, review, audit and stabilization.
- T382/T383/T384/T385/T386: require real integration, accurate API documentation, passing critical tests and formal release approval.
- If a critical dependency or defect blocks acceptance, record the affected task, owner, evidence and corrective action; continue independent work where safe. Escalate workload or scope changes for authorization rather than silently deferring required features.

Known risks include backend overload in W4 and W6, W7 workload compression, missing contract details and unverified live dependency changes. Parallel scheduling does not eliminate effort or final integration requirements.

## 6. Team agreement and decision

The PM confirmed on 9 December that all five team members agreed to the updated W4–W7 parallel development plan. The PM also confirmed successful T304 smoke testing and T308 integration testing. These are reported confirmations, not independently collected signatures or test evidence.

**Decision: GO for continued parallel development.** The contingency remains available if integration regresses. This decision is not final software acceptance or authorization for deployment.

## 7. Completion recommendation

T365's scope review, sequencing recommendation, affected owners and fallback strategy are documented. Team agreement to the updated plan is PM-confirmed. Before closing T365, the PM should confirm that this specific fallback reflects the team's agreement, link available T304/T308 evidence or explicitly record its absence, and record the T308 checkpoint reconciliation by the existing deadline. No tracker status has been changed by this report.
