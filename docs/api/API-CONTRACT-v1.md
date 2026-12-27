# K-ID API contract v1

**T367 | 2026-12-09 | 1.1.0-draft | Proposed extension; team approval pending**

## Architecture and scope
React → NestJS → internal FastAPI; NestJS alone accesses PostgreSQL. See [ADR-001](../architecture/ADR-001-main-api-architecture.md). Local manual setup first, Compose later, cloud after integration. All endpoints below are target requirements, not deployed capabilities. Only synthetic or authorized data; no merge endpoint or automatic merge. P0 required, P1 after P0 stable, P2 optional (Postman collection). The scanner extension below permits temporary document review. Persistent national ID fields, phone and email on identity records, full database scanning and multi-tenant deployment remain outside this contract. Single authorized dataset boundary only; real multi-organization deployment blocked until isolation is implemented.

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
| POST | /api/v1/names/duplicates/check | ALL | P0 | DuplicateCheckRequest | DuplicateCheckResult | Compare one name against up to 50 candidates |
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

`POST /api/v1/names/duplicates/check` accepts `name` and 1–50 `candidates`. Its response returns each candidate's spelling, known-variant and phonetic scores, the hybrid `/api/compare` score, `matchedBy`, and a per-candidate decision; `bestMatch` is the highest-ranked candidate or null. It uses the same <50 `no_match`, 50–79 `review`, and >=80 `likely_match` bands. This API is a review aid and does not establish identity.

## Identity and search
UUID and generated immutable unique KID reference, never reused. Required Khmer name; optional Latin name, DOB, gender, province. Timestamps automatic. Admin create/update/archive/restore; no permanent delete endpoint. Viewer sees reference, names, birth year and operational metadata only; full DOB/gender/province excluded, including filters, sorting and indirect leakage. Reviewer reads active full records; Admin alone sees archived records. Search exact ID/reference/name or intelligent name with optional allowed filters; similarity is name-only. No automatic multi-attribute score. Page defaults 1/20, max 100; stable tie-break by ID proposed. Default sort: intelligent search and duplicates score descending, records/users creation descending, pending queue oldest first, audit newest first. Allowlist sort fields by role; reject restricted filters. Advanced sorting/filtering P1; basic search P0. No unbounded result sets.

## Duplicate and review lifecycle
Manual pair comparison available to all active roles using permitted active records; Reviewer/Admin can submit candidate. Automatically check on create/update, no blocking solely for similarity. Candidate pair must be distinct, unordered and deduplicated; preserve evidence snapshot and threshold version. If NLP unavailable save record with PENDING check; Admin recheck endpoint proposed, no background queue required. Archive excludes records from new matching; historical evidence retained with access controls. P0 shared review queue; P1 claim/release/reassign with atomic version checks and assignment history. Reviewer/Admin append decisions CONFIRMED_MATCH, REJECTED_MATCH, NEEDS_FURTHER_REVIEW with mandatory justification; never edit/delete prior decisions. Latest valid decision current, corrections reference prior decision. Record IDs, reviewer ID, timestamp, original score/explanation preserved. Expected version prevents concurrent conflicting submissions (409). No merge or mutation of identities from decision. Proposed rule: assigned reviewer or Admin may decide claimed cases; unclaimed P0 cases available to Reviewer/Admin. Needs further review returns to queue; correction allowed by Reviewer/Admin subject to concurrency. Recheck of changed evidence must not silently overwrite past decisions; owner to confirm case revision behavior.

## Internal service and health
NestJS calls internal FastAPI `POST /api/compare`; the standalone service also provides `POST /api/romanize` and `POST /api/duplicates/check`, which returns per-candidate spelling, variant, phonetic, and hybrid comparison scores with individual decisions and a best match. NestJS exposes the versioned `/api/v1/names/duplicates/check` adapter for React; React never calls FastAPI directly. The duplicate-check aggregate score is produced by the same hybrid compare engine as `/api/compare`; scores are review evidence, not identity proof. Timeout 10 seconds per attempt, max one retry for transient failures only; no retry for invalid input. Validate upstream schema, map 502/503/504; never invent score. Authentication, exact search, record management, existing reviews and audit remain available during NLP outage. Intelligent search/comparison unavailable. Public health minimal status/time; Admin detailed NestJS/Postgres/FastAPI/NLP readiness. Healthy all up, degraded NLP down, unhealthy core dependency down (503). Current FastAPI health only reports ok; readiness probe required. Do not expose internal addresses. Candidate search batching and latency budgets need integration validation.

## Audit and privacy
Append-only audit events: login success/failure, registration/approval/rejection/suspension, role changes, logout/session revocation, identity create/update/archive/restore, duplicate detection, review/correction, threshold changes, audit access and unauthorized access attempts. Actor where known, event ID, action, resource ID, timestamp, outcome, request ID. No ordinary search/comparison logging, raw names, credentials or unnecessary personal data. Admin read only. Preserve authorized correction/deletion policy; retention durations and production deletion/backup handling pending organization approval. No real data deployment before privacy approval.

## Approval and acceptance
SOKHOM PANHA architecture/security/scope; PRAVE VINUTH React adapter; SOTH PICHPANHA NestJS/database; THOU LAIHENG NLP and threshold evaluation; YI MONIROM full-stack/dataset validation. T367 extension approval pending for all five members. PM owns formal QA; Monirom owns full-stack and dataset work. Verify schema and algorithm gaps in [compatibility report](API-COMPATIBILITY-REPORT.md). QA tests: valid Khmer/Latin/mixed, empty/oversize/markup, null score, role field leakage, token rotation/revocation, rate limits, duplicate pair concurrency, review correction, archive/restore, NLP outage and health, audit redaction. All runtime tests not executed. Commit Markdown/YAML together; breaking changes require team approval and version change; link T367, T291 and T7. No tracker update or repository push performed.

## T367 extension — Week 4–7
All public operations are target/proposed, not verified implemented. Existing T291 routes and schemas are preserved. New routes and policy defaults below require owner approval. No automatic merge.

| Method | Route | Role | Priority | Owner/task |
|---|---|---|---|---|
| POST | `/api/v1/identities/import` | ADMIN | P0 | T333/T334 Monirom |
| GET | `/api/v1/identities/import/template` | ADMIN | P0 | T333/T334 Monirom |
| GET | `/api/v1/identities/export` | ADMIN | P1 | T380 Soth / T381 Vinuth |
| GET | `/api/v1/data-quality/summary` | ADMIN | P0 | T335 Monirom |
| GET | `/api/v1/data-quality/issues` | ADMIN | P0 | T335 Monirom |
| GET | `/api/v1/dashboard` | ADMIN | P1 | T375 Monirom / T376 Vinuth |
| GET | `/api/v1/settings/preferences` | ADMIN | P1 | T377 Soth / T378 Vinuth |
| PUT | `/api/v1/settings/preferences` | ADMIN | P1 | T377 Soth / T378 Vinuth |
| GET | `/api/v1/settings/preferences/history` | ADMIN | P1 | T377 Soth / T378 Vinuth |

### CSV policy (proposed)
Admin only initially. UTF-8 with optional BOM, comma-separated RFC 4180 quoting; header `khmerName,latinName,dateOfBirth,gender,province`; only khmerName required, optional blanks become null. Reject unknown/duplicate headers, malformed encoding or CSV, >1 MiB or >1000 data rows before writes. Row numbers are logical CSV record numbers starting at 2. Reuse identity validation; reject repeated rows and exact duplicates (same normalized names and optional attributes, null-safe); similar but non-identical rows follow normal candidate workflow, never merge. Commit accepted rows in one transaction with audit or roll back on unexpected failure. Counts reconcile; return one primary issue per rejected row, no raw names in error messages. Import ID and aggregate rejection counts persist for quality reporting. Export uses same permitted search filters, stable ordering, maximum 1000 rows; reject excess rather than silently truncate. UTF-8 BOM, attachment, header even when empty; escape formula-leading cells (including leading whitespace/control before =,+,-,@) with apostrophe, then CSV quote. No secrets or restricted fields; audit actor/count/outcome, not raw rows.

### Dashboard and quality
Admin-only initial proposal; no cross-dataset aggregates. Counts use active records unless explicitly archived; duplicate counts count distinct candidates; pending includes PENDING, IN_REVIEW, NEEDS_FURTHER_REVIEW; confirmed/rejected count latest decisions, not historical events. Import totals count committed batches. Quality counts are distinct affected records per rule and may overlap. Issues identify records by UUID and rule only; no raw values. Recent activity at most ten sanitized events. Zero for empty datasets; if a dependency is unavailable return 503 rather than fabricated zero.

### Settings and audit
Keep existing threshold endpoints and validated threshold policy. Preferences allow only defaultPageSize (proposed default 20), 1–100; reason required; versioned, atomic persistence and audit, no secrets. Audit filters actor/action/resource/outcome/from/to; stable timestamp and ID; UTC from inclusive, to exclusive; reject invalid ranges and unknown filters.

### Parallel implementation and acceptance
T340/T341/T342 auth; T315/T317 records; T373/T318 search (reuse existing search route, exact mode available without NLP); T304/T302 comparison; T324/T325 candidate retrieval via existing duplicate list; T326/T327 review; T343 audit. Use existing schemas and fictional fixtures. T367 does not certify runtime. Internal NLP YAML documents raw response separately; confirm dictionaryEntry type and health path with Laiheng before implementation. Preserve existing public method enum until hybrid model contract amendment approved; do not label hybrid output as Levenshtein. T310 verifies security, T313 environment, T383 final actual API documentation.

### Approval checklist
PM: scope, roles, limits, validation and QA; Soth: persistence, auth, settings/export; Vinuth: frontend DTOs; Laiheng: internal schema and model versioning; Monirom: CSV/quality/dashboard and dataset. All extension approvals pending. Requested deadline Dec 12; tracker screenshot Dec 11 due to calendar. No schedule changes.

## Intelligent Document Scanning & Identity Matching

The approved feature lets an operator transcribe identity entries from authorized documents, compare names against active identities and explicitly confirm a disposition for each entry. The routes and wire formats below are proposed. The React scanner currently simulates an upload with local state. NestJS implements identity CRUD and organization-scoped ranked search. FastAPI implements comparison, romanization and candidate checks. OCR, scan sessions, protected previews, cleanup and transactional bulk confirmation require implementation.

### Public workflow

All paths below are relative to `/api/v1/scan-sessions`. Use the current active user's access JWT. All operations require both session ownership and the authenticated organization. NestJS derives both from the principal, including when resolving document, entry and candidate IDs. A Viewer has no scanner access.

| Method and suffix | Access | Result |
|---|---|---|
| POST collection | Admin, Reviewer | Send one or more repeated multipart `files` parts. A 201 session snapshot contains the session UUID, version, expiry and document IDs in upload order. |
| GET /{sessionId} | Admin, Reviewer | Poll status, page issues, extracted entries, intra-session duplicate flags and ranked recommendations. |
| GET /{sessionId}/documents/{documentId}/preview | Admin, Reviewer | Stream the validated original with its verified content type and `Cache-Control: no-store`. Require authentication on each read. |
| PATCH /{sessionId} | Admin, Reviewer | Send `expectedVersion` and ordered `changes` to add an entry, replace its fields or remove an incorrect entry. Return the updated snapshot. |
| POST /{sessionId}/confirm | Admin | Submit a complete set of explicit decisions and an `Idempotency-Key` UUID. Return a receipt with IDs for selected, created and skipped entries. |
| DELETE /{sessionId} | Admin, Reviewer | Cancel the session, revoke preview access and schedule deletion. |

Accept camera captures encoded as JPEG or PNG, uploaded JPG/JPEG and PNG images (including batches), and single- or multi-page PDFs. Verify extension when supplied, declared MIME type, byte signature and successful bounded decoding. Apply per-file and aggregate byte, file-count, decoded image and PDF page limits before accepting or queuing work. Reject mismatches, malformed files and encrypted PDFs. Numeric limits, session lifetime and OCR technology are pending configuration or evaluation decisions.

NestJS creates a session in `processing`. Successful extraction moves it to `review`, including partial results and readable pages containing zero entries. When no document can be processed, return `failed` with sanitized issues. Preserve document IDs and 1-based page numbers on OCR entries. Manually added entries have null source document and page. Each published change advances the version. Only a review session accepts edits or confirmation. Expiration and cancellation can terminate processing, review or failed sessions. A terminal transition fences late worker results.

### Extraction and matching

NestJS sends one binary multipart `file` per call to the proposed private FastAPI `POST /api/ocr/extract` using a service credential. FastAPI processes printed Khmer and Latin on every page. Handwriting is optional. Return a raw `OcrResult` with one ordered outcome per page. A page with readable content and extraction issues is partial. The document is complete when all pages complete, failed when all fail, and partial otherwise. NestJS maps page issues to the originating document. FastAPI receives no database access, browser token or client-supplied storage URL.

A fictional internal response for a single-page image is:

```json
{"status":"complete","pages":[{"page":1,"status":"complete","entries":[{"fields":{"khmerName":null,"latinName":"Dara Example","dateOfBirth":null,"gender":null,"documentNumber":null,"address":null,"nationality":null},"ocrConfidence":{"latinName":0.91}}],"issues":[]}]}
```

All seven field keys are required in a draft. Missing, ambiguous or unreadable values are null. Preserve the document number as text and the date as an unambiguous calendar date. Do not infer gender, nationality or a missing script. OCR confidence measures transcription quality per field on a 0–1 scale. Omit a score when unavailable, and clear it on human correction.

For draft duplicates, compare distinct entries across all uploaded pages. Flag equal nonempty normalized names and use existing comparison evidence for similar names only under a validated duplicate policy. Return symmetric, unique peer entry IDs. Empty fields alone cannot establish a duplicate. For database matches, reuse organization-scoped active identity search and existing FastAPI candidate checks. Score each available name, keep the best available name score per identity and rank descending with identity ID as tie-break. Bound the candidate set. Similarity ranges from 0 to 100. Omit unavailable scores from ranking and distinguish unavailable or partial matching from a completed search with zero hits. Recompute affected results after edits. Flags and scores never authorize a merge or an overwrite.

### Review, confirmation and cleanup

React shows the original beside editable fields, page issues, duplicate peers and candidates. Fetch permitted candidate details through the existing NestJS identity route. An operator may add missed entries, remove spurious entries, select an active identity, propose creating one, or skip. Show which fields can be saved before confirmation. Reviewer access covers draft review only. Under the owner-only proposal, sessions intended for a bulk save must be opened by an Admin. The existing runtime identity-create and bulk-import guards also recognize SUPERADMIN. The proposed scanner grants access only to the specified scanner roles.

For example, an Admin reviews entry `00000000-0000-4000-8000-000000000001` and sends the following confirmation with a fresh idempotency key:

```json
{"expectedVersion":3,"decisions":[{"entryId":"00000000-0000-4000-8000-000000000001","action":"select","identityId":"00000000-0000-4000-8000-000000000002"}]}
```

```json
{"success":true,"data":{"sessionId":"00000000-0000-4000-8000-000000000003","selected":[{"entryId":"00000000-0000-4000-8000-000000000001","identityId":"00000000-0000-4000-8000-000000000002"}],"created":[],"skipped":[]}}
```

NestJS must recheck ownership, permissions, version, expiry, active targets and one unique decision per current entry. Lock the session and commit all approved creates, selection outcomes, audit events and the minimal receipt atomically in PostgreSQL. Reuse identity creation validation (including required Khmer name) and existing duplicate/review rules. Selections reference existing identities without editing them. A skip produces no identity write. A failure rolls back the whole batch. For the same owner, organization, session, key and payload, return the committed receipt before checking the old version. Reject key reuse with changed inputs and a second confirmation under a different key. Serialize concurrent attempts, cancellation and expiration.

The current create controller persists Khmer and Latin names, date of birth and gender. Document number, address and nationality are review-only until an approved schema, permission and retention policy exists. Never map the document number to the generated KID reference or address to province. Use approved fields only. Linking review decisions to a scan and coordinating identity writes and audit in one transaction are integration gaps.

Encrypt temporary originals and drafts, restrict storage access to authorized services, and revoke reads immediately on confirmation, cancellation or expiry. NestJS must arrange durable, retryable cleanup of originals, extracted drafts, thumbnails and OCR worker copies, including abandoned jobs. Retain only approved identities and necessary audit/receipt metadata under the approved retention policy. Log actor, resource IDs, outcome and request ID. Exclude filenames, document bytes, field values, OCR text, tokens and upstream diagnostics from logs and errors.

Use the public error envelope. Return 400 for invalid fields, 401 for missing authentication, 403 for forbidden roles, 404 for missing or out-of-scope resources, 409 for stale versions, conflicting keys or invalid states, 413 for limits, 415 for type mismatches and 429 for throttling. A service outage before accepting work can return 503. After acceptance, expose upstream failure, timeout or malformed responses as sanitized session issues. AI owns extraction quality and page-level failures, NestJS owns orchestration, permissions, matching, persistence and cleanup, and React owns capture, polling, corrections and explicit confirmation through NestJS.
