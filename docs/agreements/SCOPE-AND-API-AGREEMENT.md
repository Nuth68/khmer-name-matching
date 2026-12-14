# K-ID — Project scope and API agreement

**Task:** T7 — Project scope and API contract agreed  
**Prepared:** 2026-12-03 | **Scheduled:** 2026-11-30 → 2026-12-04  
**Owner:** SOKHOM PANHA | **Status:** Draft for team review; not signed  
**Contract baseline:** 1.0.0-draft

## 1. Decision baseline

- [T290 — ADR-001: Main API architecture](../architecture/ADR-001-main-api-architecture.md): accepted by the team as reported by the PM; independent signatures not supplied.
- [T291 — API contract v1](../api/API-CONTRACT-v1.md) and [OpenAPI specification](../api/openapi-v1.yaml): PM-approved target requirements; formal team approval pending.
- [Compatibility report](../api/API-COMPATIBILITY-REPORT.md) and [changelog](../api/CHANGELOG.md): implementation gaps, proposed security amendments and version history.

These are repository-relative links; confirm they resolve in the published repository and record the reviewed commit: **Pending**. This agreement does not supersede the versioned contract or silently amend existing security requirements.

## 2. Scope and integration architecture

K-ID is a 10-week academic MVP for Khmer and Latin name matching and human-reviewed identity resolution using fictional or properly authorized data. A similarity score is not proof of identity. No automatic or manual merge endpoint is included.

```mermaid
flowchart LR
  R[React] --> N[NestJS public API]
  N --> P[Internal FastAPI NLP]
  N --> D[(PostgreSQL)]
```

React calls NestJS exclusively; NestJS owns authorization, application workflows and PostgreSQL access; Python owns NLP normalization and matching. The public NestJS comparison route is versioned; the standalone FastAPI service uses `POST /api/compare`, `POST /api/romanize`, and `POST /api/duplicates/check`. Direct React-to-FastAPI is rejected for application integration. Local manual setup precedes Compose and later cloud deployment.

## 3. Use cases and priorities for team approval

| Use case | Actor | Expected outcome | Priority |
|---|---|---|---|
| Register, approve and authenticate | Applicant / Admin / active user | Pending registration, approved Viewer by default, secure sessions and role enforcement | P0 |
| Compare Khmer/Latin names | Active users | Score and actual matching explanation; unavailable score is null | P0 |
| Manage identity records | Admin | Create, update, archive, restore; UUID and immutable reference | P0 |
| Search permitted identities | Active users | Exact and intelligent name search, basic pagination and role-safe fields | P0 |
| Detect potential duplicates | System / active users / Reviewer / Admin | Create/update checks and manual pair comparison; Reviewer/Admin submit cases; no automatic identity decision | P0 |
| Review candidate | Reviewer / Admin | Confirm, reject or request further review; mandatory justification and immutable correction history | P0 |
| Audit and secure access | Admin / system | Critical events logged, restricted field visibility, secure sessions | P0 |
| Health and API documentation | Team / Admin | Minimal public health, detailed Admin health, versioned contract and Swagger | P0 |
| Threshold calibration and active settings | NLP / QA / Admin | Validated thresholds; initial developer-managed configuration permitted | P0 |
| Claim, release and reassign cases | Reviewer / Admin | Controlled assignment and concurrency protection | P1 |
| Manage threshold settings and history | Admin | Versioned changes with reasons and audit | P1 |
| Advanced filters and sorting | Authorized users | Role-safe filtering and sorting | P1 |
| Postman collection | Team | Optional testing aid | P2 |

P0 is required for MVP acceptance; P1 follows stable P0; P2 is optional. Security and privacy gates are not optional. Out of scope: merging, national IDs, biometrics, facial recognition, full database scans, multi-tenancy, MFA, automatic threshold optimization, import/export and document scans. Single authorized dataset only; real multi-organization deployment is blocked until isolation is implemented. No real data deployment before privacy approval.

## 4. API agreement baseline (pending team sign-off)

Public base `/api/v1`; health `/api/health`; Swagger `/api/docs`. JSON UTF-8. Success: `success`, `data`; error: `success`, `error.code`, `error.message`, `error.details`; paginated results add `meta.page`, `meta.limit`, `meta.total`, `meta.totalPages` (default 20, maximum 100). HTTP 400 validation; 401/403 authentication/authorization; 409 conflict; 502/503/504 upstream failure. Health 503 uses health envelope. Consult OpenAPI for exact schemas.

| Response schema | Fields carried forward from OpenAPI |
|---|---|
| Token | accessToken, expiresIn, user |
| User | id, fullName, email, role, status, createdAt, organization |
| CompareResult | score, confidenceLevel, comparisonType, method, explanation, details, thresholdVersion |
| IdentityViewer | id, referenceCode, khmerName, latinName, birthYear, createdAt, updatedAt, archived, duplicateCheckStatus |
| IdentityFull | Viewer fields plus dateOfBirth, gender, province |
| SearchHit | record, comparison |
| Candidate | id, leftRecordId, rightRecordId, status, comparison, assignedTo, version, createdAt, updatedAt |
| Review | id, candidateId, leftRecordId, rightRecordId, decision, justification, reviewerId, createdAt, comparison, supersedesId |
| Audit | id, actorId, action, resourceId, timestamp, outcome, requestId |
| Threshold | mediumMin, highMin, duplicateMin, reason, version, validated, createdAt, actorId |
| Health / HealthDetail | status, timestamp; dependencies for Admin detail |

Comparison request: `firstName`, `secondName` only. Names are trimmed, 1–150 Unicode code points; Khmer/Latin supported subject to actual NLP capability. `confidenceLevel` is a similarity band, not a probability. Normalized names remain nullable until supported; never invent evidence. Numeric thresholds are not approved yet. During NLP outage, save records with pending duplicate check, preserve exact search and other core operations; no fabricated scores. Ten-second timeout per attempt, at most one transient retry.

Admin manages records, users and settings; Reviewer reviews active records and cases; Viewer searches and compares permitted records only. Restricted DOB, gender and province must not leak through filters or responses. Access JWT 15 minutes, refresh 7 days with secure HttpOnly cookie, rotation and revocation; Argon2id, CSRF protection, explicit CORS and production HTTPS. Review decisions do not modify identity records. Audit logs exclude secrets and unnecessary personal information.

## 5. Open decisions and accountable owners

Dates below are **proposed review/checkpoint dates**, not new tracker deadlines or promises of implementation. Confirm dates at the meeting. All entries are open unless evidence is attached.

| ID | Open issue / required result | Accountable owner | Proposed checkpoint |
|---|---|---|---|
| O1 | Obtain five approvals, record reviewed commit and publish agreement | SOKHOM PANHA | 2026-12-04 |
| O2 | Reconcile T6 security amendments: API ownership, roles, isolation, validation, no merge; retain compatible controls | SOKHOM PANHA | 2026-12-04 |
| O3 | Verify live commit and full OpenAPI validation; reconcile Markdown/YAML | SOKHOM PANHA | 2026-12-04 |
| O4 | Confirm React DTOs, null-safe rendering, NestJS proxy and adapter plan (T294) | PRAVE VINUTH | 2026-12-04 |
| O5 | Confirm NestJS route/enum mapping, guards, session bootstrap, CSRF, rate limits, upstream client and readiness (T295) | SOTH PICHPANHA | 2026-12-04 |
| O6 | Confirm database fields, reference generation, archive/restore, review concurrency and case revision after evidence changes (T21/T293) | SOTH PICHPANHA | 2026-12-04 |
| O7 | Confirm mixed-script/unknown dictionary behavior and normalized evidence availability | THOU LAIHENG | 2026-12-04 |
| O8 | Propose numeric similarity thresholds and candidate search performance evaluation | THOU LAIHENG | 2026-12-04 |
| O9 | Confirm dataset authorization, threshold validation plan, false positives/negatives and acceptance evidence | YI MONIROM | 2026-12-04 |
| O10 | Prepare integration/security test plan including role leakage, outage, review corrections and audit redaction | YI MONIROM | 2026-12-04 |
| O11 | Define retention, authorized deletion, backups and real-data release restrictions | SOKHOM PANHA | 2026-12-04 |

The checkpoint is to agree a resolution or a follow-up deadline, not to complete every implementation. Existing tracker ownership and schedules remain unchanged. Threshold calibration must precede automatic candidate generation; privacy and security release gates remain binding.

## 6. Team review and sign-off

**Meeting date/time:** Pending scheduling  
**Meeting evidence / minutes link:** Pending  
**Reviewed Git commit:** Pending

Agenda: review T290 and alternatives; confirm scope and P0/P1/P2; walk through response schemas and role permissions; review compatibility gaps and T6 amendments; confirm owners/checkpoints; record individual decisions and publish the approved version.

| Team member | Responsibility | T290 | T291 / T7 | Approval date / evidence |
|---|---|---|---|---|
| SOKHOM PANHA | Architecture, scope, security | Approved (PM reported) | Pending formal sign-off | Pending |
| PRAVE VINUTH | React integration | Approved (PM reported) | Pending | Pending |
| SOTH PICHPANHA | NestJS and PostgreSQL | Approved (PM reported) | Pending | Pending |
| THOU LAIHENG | NLP and matching | Approved (PM reported) | Pending | Pending |
| YI MONIROM | QA and dataset | Approved (PM reported) | Pending | Pending |

Meeting decisions, objections and amendments: **Pending meeting**. Do not record attendance or approval until confirmed. Update both Markdown and YAML together; breaking changes require team approval and a new API version.

## 7. T7 completion checklist

- [x] Dated draft agreement prepared with schedule history.
- [x] T290 architecture and T291 versioned contract referenced.
- [x] Proposed use cases, response fields and priorities documented.
- [x] Unresolved issues assigned accountable owners for confirmation.
- [ ] Team meeting held and actual decisions recorded.
- [ ] All five sign-offs recorded; remaining issues have confirmed owners and follow-up dates.
- [ ] Reviewed commit and repository links verified; approved agreement published and linked in T7.

**Closure:** Keep T7 In Progress until the agreed scope and contract are formally recorded and links verified. Source implementation and runtime testing are separate work; this draft does not claim either is complete.
