# K-ID API contract v1

**T291 | 2026-12-03 | 1.0.0-draft | PM requirements accepted; team approval pending**

## Architecture and scope
React → NestJS → internal FastAPI; NestJS alone accesses PostgreSQL. See [ADR-001](../architecture/ADR-001-main-api-architecture.md). Local manual setup first, Compose later, cloud after integration. All endpoints below are target requirements, not deployed capabilities. Only synthetic or authorized data; no merge endpoint or automatic merge. P0 required, P1 after P0 stable, P2 optional (Postman collection). Import/export, document scans, national IDs, phone, email on identity records, full database scanning and multi-tenant deployment are outside this contract. Single authorized dataset boundary only; real multi-organization deployment blocked until isolation is implemented.

## Transport and security
JSON UTF-8, versioned `/api/v1`, public minimal `/api/health`; Swagger `/api/docs` local, restricted testing, disabled production. HTTPS production, explicit CORS origins, parameterized queries, encryption in transit/storage, secret management, safe rendering, rate limiting, backups and dependency scanning. Reject unknown fields, invalid types, malformed JSON, markup, prohibited controls, numeric-only names and unsupported scripts. Names 1–150 Unicode code points after trim; preserve Khmer combining marks, allow Latin accents, legitimate punctuation and mixed Khmer/Latin; Python normalizes. DOB valid and not future. HTTP 400 for field validation, 413 for oversized body. Do not expose stack traces or credentials.

## Authentication
Register full name, email, password and confirmation; optional organization and requested role (informational only). Unique email; Argon2id; password 12–128 characters. Pending/rejected/suspended accounts cannot authenticate. Approval defaults Viewer; only Admin changes roles. Access JWT 15 minutes, React memory only; refresh 7 days, hashed server-side, Secure HttpOnly cookie, rotation and reuse detection; revoke on logout, suspend all sessions on suspension. Enforce active status and current permissions even for previously issued JWTs. CSRF protection for cookie operations; trusted origins. No email verification or email recovery in MVP. Initial Admin provisioning, cookie SameSite/path and CSRF bootstrap are proposed implementation details requiring security review; no default credentials. Never log passwords/tokens.

## Response convention
Success `{ "success": true, "data": ... }`; errors `{ "success": false, "error": { "code": "VALIDATION_ERROR", "message": "Invalid input", "details": [] } }`. Lists include `meta` with page, limit, total, totalPages. HTTP 201 create, 200 read/update/action, 400 validation, 401 unauthenticated, 403 forbidden, 404 missing or safely concealed, 409 conflict, 413 body too large, 429 rate limit, 500 unexpected, 502 malformed upstream, 503 unavailable, 504 timeout. Stable error codes proposed: VALIDATION_ERROR, UNAUTHENTICATED, FORBIDDEN, NOT_FOUND, CONFLICT, PAYLOAD_TOO_LARGE, RATE_LIMITED, INTERNAL_ERROR, NLP_BAD_RESPONSE, NLP_UNAVAILABLE, NLP_TIMEOUT. Health 503 returns health envelope rather than error envelope.

## Endpoint inventory
ALL = active Admin, Reviewer, Viewer. PUBLIC refresh/logout still require session cookie and CSRF. Request and response names refer to OpenAPI schemas. Routes and field spellings beyond explicitly approved examples are proposed for team review.

| Method | Path | Access | Priority | Body | Data | Purpose |
|---|---|---|---|---|---|---|
| POST | /api/v1/auth/register | PUBLIC | P0 | Register | Ack | Register pending account |
| POST | /api/v1/auth/login | PUBLIC | P0 | Login | Token | Authenticate active account |
| POST | /api/v1/auth/refresh | PUBLIC | P0 | — | Token | Rotate refresh session |
| POST | /api/v1/auth/logout | PUBLIC | P0 | — | Ack | Revoke refresh session and clear cookie |
| GET | /api/v1/auth/me | ALL | P0 | — | User | Current user |
| GET | /api/v1/users | ADMIN | P0 | — | User[] | List users |
| GET | /api/v1/users/{id} | ADMIN | P0 | — | User | Get user |
| POST | /api/v1/users/{id}/approve | ADMIN | P0 | Reason | User | Approve account |
| POST | /api/v1/users/{id}/reject | ADMIN | P0 | Reason | User | Reject account |
| POST | /api/v1/users/{id}/suspend | ADMIN | P0 | Reason | User | Suspend account |
| POST | /api/v1/users/{id}/reactivate | ADMIN | P0 | Reason | User | Reactivate account |
| PATCH | /api/v1/users/{id}/role | ADMIN | P0 | RoleChange | User | Change role |
| POST | /api/v1/names/compare | ALL | P0 | CompareRequest | CompareResult | Compare two names without persisting ordinary requests |
| GET | /api/v1/identities | ALL | P0 | — | Identity[] | List permitted identities |
| POST | /api/v1/identities | ADMIN | P0 | IdentityCreate | IdentityFull | Create and check duplicates |
| GET | /api/v1/identities/search | ALL | P0 | — | SearchHit[] | Exact or intelligent search |
| GET | /api/v1/identities/{id} | ALL | P0 | — | Identity | Read permitted identity |
| PATCH | /api/v1/identities/{id} | ADMIN | P0 | IdentityUpdate | IdentityFull | Update and recheck duplicates |
| POST | /api/v1/identities/{id}/archive | ADMIN | P0 | — | IdentityFull | Archive identity |
| POST | /api/v1/identities/{id}/restore | ADMIN | P0 | — | IdentityFull | Restore identity |
| POST | /api/v1/identities/{id}/recheck | ADMIN | P0 | — | IdentityFull | Recheck identity |
| POST | /api/v1/duplicates/compare | ALL | P0 | Pair | CompareResult | Manually compare two active records |
| POST | /api/v1/duplicates | ADMIN, REVIEWER | P0 | Pair | Candidate | Submit potential duplicate for review |
| GET | /api/v1/duplicates | ADMIN, REVIEWER | P0 | — | Candidate[] | List review candidates |
| GET | /api/v1/duplicates/{id} | ADMIN, REVIEWER | P0 | — | Candidate | Read candidate |
| POST | /api/v1/duplicates/{id}/claim | ADMIN, REVIEWER | P1 | Version | Candidate | Claim candidate |
| POST | /api/v1/duplicates/{id}/release | ADMIN, REVIEWER | P1 | Version | Candidate | Release candidate |
| POST | /api/v1/duplicates/{id}/assign | ADMIN | P1 | Assign | Candidate | Reassign candidate |
| POST | /api/v1/duplicates/{id}/reviews | ADMIN, REVIEWER | P0 | ReviewInput | Review | Append decision or correction |
| GET | /api/v1/duplicates/{id}/reviews | ADMIN, REVIEWER | P0 | — | Review[] | Immutable candidate review history |
| GET | /api/v1/reviews | ADMIN, REVIEWER | P0 | — | Review[] | List review decisions |
| GET | /api/v1/reviews/{id} | ADMIN, REVIEWER | P0 | — | Review | Read decision |
| GET | /api/v1/audit-logs | ADMIN | P0 | — | Audit[] | Read audit events |
| GET | /api/v1/settings/thresholds | ADMIN | P0 | — | Threshold | Read active thresholds |
| PUT | /api/v1/settings/thresholds | ADMIN | P1 | ThresholdInput | Threshold | Create and activate approved threshold version |
| GET | /api/v1/settings/thresholds/history | ADMIN | P1 | — | Threshold[] | List threshold versions |
| GET | /api/health | PUBLIC | P0 | — | Health | Minimal health |
| GET | /api/v1/system/health | ADMIN | P0 | — | HealthDetail | Detailed dependency health |

## Matching and thresholds
`POST /api/v1/names/compare` accepts only `firstName`, `secondName`. Example: `{ "firstName": "សុខ ដារ៉ា", "secondName": "Sokh Dara" }`. FastAPI currently returns score, explanation, distance, maxLength, method, matchedVariant, variantType, dictionaryEntry. NestJS maps actual evidence into public details; normalized names are nullable until NLP exposes them. Method retains actual algorithm enum, not invented cross_script method. Detect Khmer/Latin/mixed script; dictionary-assisted cross-script only where supported. Null score means unavailable, not zero; no classification or candidate ranking for null. `confidenceLevel` means similarity band only, never probability. Low < mediumMin; medium >= mediumMin and < highMin; high >= highMin. Require mediumMin < highMin; duplicateMin independent. Initial numeric thresholds not approved; QA/NLP must validate before automatic candidate generation. Until then mark check pending, do not fabricate scores. Admin versioned settings changes require reason, validated configuration, audit, no restart; preserve previous evidence and decisions. P0 developer-managed validated configuration may precede P1 UI/history. Ordinary comparison requests not persisted by default.

## Identity and search
UUID and generated immutable unique KID reference, never reused. Required Khmer name; optional Latin name, DOB, gender, province. Timestamps automatic. Admin create/update/archive/restore; no permanent delete endpoint. Viewer sees reference, names, birth year and operational metadata only; full DOB/gender/province excluded, including filters, sorting and indirect leakage. Reviewer reads active full records; Admin alone sees archived records. Search exact ID/reference/name or intelligent name with optional allowed filters; similarity is name-only. No automatic multi-attribute score. Page defaults 1/20, max 100; stable tie-break by ID proposed. Default sort: intelligent search and duplicates score descending, records/users creation descending, pending queue oldest first, audit newest first. Allowlist sort fields by role; reject restricted filters. Advanced sorting/filtering P1; basic search P0. No unbounded result sets.

## Duplicate and review lifecycle
Manual pair comparison available to all active roles using permitted active records; Reviewer/Admin can submit candidate. Automatically check on create/update, no blocking solely for similarity. Candidate pair must be distinct, unordered and deduplicated; preserve evidence snapshot and threshold version. If NLP unavailable save record with PENDING check; Admin recheck endpoint proposed, no background queue required. Archive excludes records from new matching; historical evidence retained with access controls. P0 shared review queue; P1 claim/release/reassign with atomic version checks and assignment history. Reviewer/Admin append decisions CONFIRMED_MATCH, REJECTED_MATCH, NEEDS_FURTHER_REVIEW with mandatory justification; never edit/delete prior decisions. Latest valid decision current, corrections reference prior decision. Record IDs, reviewer ID, timestamp, original score/explanation preserved. Expected version prevents concurrent conflicting submissions (409). No merge or mutation of identities from decision. Proposed rule: assigned reviewer or Admin may decide claimed cases; unclaimed P0 cases available to Reviewer/Admin. Needs further review returns to queue; correction allowed by Reviewer/Admin subject to concurrency. Recheck of changed evidence must not silently overwrite past decisions; owner to confirm case revision behavior.

## Internal service and health
NestJS calls internal FastAPI POST `/api/v1/names/compare`; legacy `/api/compare` not used by React. Timeout 10 seconds per attempt, max one retry for transient failures only; no retry for invalid input. Validate upstream schema, map 502/503/504; never invent score. Authentication, exact search, record management, existing reviews and audit remain available during NLP outage. Intelligent search/comparison unavailable. Public health minimal status/time; Admin detailed NestJS/Postgres/FastAPI/NLP readiness. Healthy all up, degraded NLP down, unhealthy core dependency down (503). Current FastAPI health only reports ok; readiness probe required. Do not expose internal addresses. Candidate search batching and latency budgets need integration validation.

## Audit and privacy
Append-only audit events: login success/failure, registration/approval/rejection/suspension, role changes, logout/session revocation, identity create/update/archive/restore, duplicate detection, review/correction, threshold changes, audit access and unauthorized access attempts. Actor where known, event ID, action, resource ID, timestamp, outcome, request ID. No ordinary search/comparison logging, raw names, credentials or unnecessary personal data. Admin read only. Preserve authorized correction/deletion policy; retention durations and production deletion/backup handling pending organization approval. No real data deployment before privacy approval.

## Approval and acceptance
SOKHOM PANHA architecture/security/scope; PRAVE VINUTH React adapter; SOTH PICHPANHA NestJS/database; THOU LAIHENG NLP and threshold evaluation; YI MONIROM QA/dataset validation. All five approvals pending for T291. Verify schema and algorithm gaps in [compatibility report](API-COMPATIBILITY-REPORT.md). QA tests: valid Khmer/Latin/mixed, empty/oversize/markup, null score, role field leakage, token rotation/revocation, rate limits, duplicate pair concurrency, review correction, archive/restore, NLP outage and health, audit redaction. All runtime tests not executed. Commit Markdown/YAML together; breaking changes require team approval and version change; link T291 and T7. No tracker update or repository push performed.
