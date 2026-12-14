# T313 / T312 — Week 04 progress and corrective actions

**Project:** Khmer Intelligent Identity Resolution Platform (K-ID)
**Team:** Wait Until Tomorrow
**Date:** 2026-12-11 (ICT)
**PM / QA owner:** SOKHOM PANHA
**Tested main baseline:** `50a07e17cab4fa13aa20577cd906167edf9c7543`
**Record status:** Prepared for PM approval; no team sign-off asserted.

## Progress and dependencies

| Task / area | Evidence-based disposition |
|---|---|
| T308 integration | Current comparison path and database connectivity demonstrated; historical execution not independently reconstructed. |
| T309 integration work | No separate task-specific acceptance evidence established in this review. |
| T310 QA | Original findings retested on updated build; acceptance still blocked. |
| T311 demonstration | Technical evidence sufficient for core comparison; PM acknowledgment pending. |
| T312 corrective actions | This dated record prepared; owners and priorities proposed. |
| T346 role-protected operation / audit | Blocked; anonymous retrieval confirmed; allowed/denied role operations and audit trail not verified. |
| T313 milestone | NO-GO; recommend In Progress. |

## Corrective action register

Severity and owners are proposed, not assigned in GICITC. P0 = gate blocker; P1 = high-priority remediation; P2 = follow-up.

| ID | Finding / evidence | Severity / priority | Proposed owner | Closure evidence |
|---|---|---|---|---|
| T313-DEF-01 | DB restart coincided with backend termination/restart count 1; exact crash mechanism unverified | High / P0 | SOTH PICHPANHA | Handle pool errors; demonstrate no unexpected crash and automatic recovery. |
| T313-DEF-02 | Nginx used 172.18.0.4 while Docker DNS/backend reported 172.18.0.2; 502 until reload | High / P0 | SOTH PICHPANHA | Dynamic DNS or equivalent; repeat restart without manual reload. |
| T313-DEF-03 | `/healthz` reports static 200 while API gateway fails | Medium / P1 | SOTH PICHPANHA | Readiness detects unavailable upstream. |
| T313-DEF-04 | Backend error logs include internal connection/session details | Medium / P1 | SOTH PICHPANHA | Sanitized logs; avoid committing raw sensitive diagnostics. |
| T313-DEF-05 | Anonymous GET identities returns 200 and full fictional DOB | Critical / P0 | SOTH PICHPANHA; YI MONIROM (RBAC) | Anonymous denied; role and organization boundaries verified. |
| T313-DEF-06 | Invalid name characters accepted with score 0 | High / P0 | SOTH PICHPANHA; THOU LAIHENG | Reject invalid names consistently at API boundary. |
| T313-DEF-07 | 151 characters rejected with 413 rather than contract 400 | Medium / P1 | SOTH PICHPANHA | Contract-aligned status and error body; boundary tests. |
| T313-DEF-08 | Raw NLP result, hybrid-xgboost method and dictionaryEntry object differ from draft contract | High / P0 | SOKHOM PANHA; THOU LAIHENG; SOTH PICHPANHA | Approve aligned schemas and validate both interfaces. |
| T313-DEF-09 | Role-specific access and audit not verified | Blocked / P0 | YI MONIROM; SOTH PICHPANHA; SOKHOM PANHA (QA) | Authorized role accounts, allowed/denied operations and linked audit evidence. |
| T313-DEF-10 | Default Compose published ports are not loopback restricted; QA override mitigates locally | High / P1 | SOTH PICHPANHA | Safe default bindings or approved deployment controls. |
| T313-DEF-11 | Broken logo visible in screenshots | Low / P2 | PRAVE VINUTH | Verify asset path and browser rendering. |

## T310 retest disposition

Recommend closing DEF-022 (explanation), DEF-023 (disclaimer), DEF-025/027 (independent/inconsistent scoring), DEF-029 (hybrid method UI support), DEF-031 (silent outage scoring) for the tested scenarios only. DEF-015/016 (health and comparison routes) and DEF-019 (gateway routing) passed smoke retest. Empty input rejected at NestJS; direct NLP behavior not retested. Do not close internal contract mismatches or unrelated historical findings without evidence. Existing T310 files remain unchanged.

## Environment and QA limitations

Disk shortage resolved locally; exact cleanup commands and preservation of unused resources not verified. Port conflicts avoided using external override. Initial NLP dependency download timed out, retry succeeded without source changes. Docker Desktop/context issues bypassed using default engine. Initial browser setup failure corrected in external QA script. Database fixture persistence confirmed after restart, but marker persistence and container recreation not tested. Manual Nginx reload restored 200; not a permanent fix. No full regression or AI accuracy acceptance. No external telemetry configured according to startup log; this is not a comprehensive privacy audit.

## Week 5 priorities and handoff

Prioritize authentication/RBAC (T340–T342), recovery and validation/contract fixes before exposing identity operations. Continue contract-first fictional-data development for identity/search/duplicate workflows (T315, T317, T373, T318, T324, T319, T325, T369) in parallel where safe. PM tracks remediation and QA (T321/T322); audit implementation remains planned for Week 6 (T343), so T346 cannot be accepted prematurely. Reassess gate when P0 evidence is available; do not silently change scope, dependencies or due dates. No automatic merge or real data use.

**Approval and tracking:** PM confirmation of owners, priorities, closure recommendations and conditional Week 5 GO pending. No repository or GICITC status changes made by this record.
