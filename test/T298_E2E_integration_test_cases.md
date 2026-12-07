# T298 — End-to-End Integration Test Cases (K-ID v1)

**Task:** T298 — Prepare integration tests and baseline dataset (linked to T299 Blocking Action B09)  
**Owner:** YI MONIROM  
**Architecture:** `React (Web) → NestJS (Public API) → FastAPI (Internal NLP) & PostgreSQL`  
**Contract Reference:** `docs/api/API-CONTRACT-v1.md` (v1.0.0-draft), `docs/reviews/WEEK-03-INTEGRATION-READINESS-REVIEW.md` (T299)  
**Execution Status as of 2026-12-07:** **READY FOR EXECUTION / BLOCKED ON INTEGRATION** (NestJS `/api/v1/*` endpoints, PostgreSQL migrations, and React-to-NestJS proxy are not yet implemented).

---

## 1. Test Environment & Preconditions

1. **Services running:**
   - PostgreSQL with applied schema/migrations (`docs/database/identity-records-schema.sql`).
   - Internal FastAPI NLP service (`matching-algorithm/api_server.py`) on internal port (e.g., `127.0.0.1:8000`).
   - NestJS Public API (`backend/`) connected to PostgreSQL and FastAPI.
   - React Web UI (`web/`) proxying `/api` to NestJS (not directly to FastAPI).
2. **Test accounts (synthetic only):**
   - `admin@test.local` (Active `ADMIN`)
   - `reviewer@test.local` (Active `REVIEWER`)
   - `viewer@test.local` (Active `VIEWER`)
   - `pending@test.local` (Pending approval)
   - `suspended@test.local` (Suspended)
3. **Test data policy:** Use only synthetic/fictional pairs from `data/samples/fictional_pairs.csv` or `data/splits/test.csv`. Do not use real personal records.

---

## 2. End-to-End Integration Test Cases

### A. Architecture & Health Checks

| ID | Title | Priority | Preconditions | Test Data / Request | Steps | Expected Result | Status |
|---|---|---|---|---|---|---|---|
| **E2E-INT-001** | Public minimal health check | P0 | NestJS running | `GET /api/health` (unauthenticated) | 1. Send `GET /api/health`. | HTTP `200`; minimal health envelope (`status`, `time`); no internal FastAPI/DB addresses or stack traces exposed. | Blocked (B02) |
| **E2E-INT-002** | Admin detailed health check (all healthy) | P0 | Admin logged in; Postgres & FastAPI up | `GET /api/v1/system/health` | 1. Call as `ADMIN`. 2. Call as `VIEWER` or `REVIEWER`. | `ADMIN` gets HTTP `200` with NestJS/Postgres/FastAPI/NLP readiness (`healthy`). Non-admin gets HTTP `403` (`FORBIDDEN`). | Blocked (B02) |
| **E2E-INT-003** | React proxies `/api` to NestJS, not FastAPI | P0 | Web, NestJS, FastAPI running | UI Name Comparison page | 1. Open React app. 2. Trigger comparison. 3. Inspect network request & NestJS logs. | Request goes to NestJS `/api/v1/names/compare` with `{ "success": true, "data": ... }` envelope; React never calls Python port `8000` directly. | Blocked (B04) |

### B. Authentication, Sessions & RBAC Permissions

| ID | Title | Priority | Preconditions | Test Data / Request | Steps | Expected Result | Status |
|---|---|---|---|---|---|---|---|
| **E2E-INT-004** | Register, approve, and login lifecycle | P0 | NestJS + Postgres up | `POST /api/v1/auth/register`, `POST /api/v1/users/{id}/approve`, `POST /api/v1/auth/login` | 1. Register new user (`pending`). 2. Attempt login before approval. 3. `ADMIN` approves user. 4. Login as user. 5. Call `GET /api/v1/auth/me`. | Step 2 fails (`401`/`403`). Step 3 defaults role to `VIEWER`. Step 4 returns access JWT (15m, React memory) + `HttpOnly` refresh cookie (7d). Step 5 returns user profile. | Blocked (B02) |
| **E2E-INT-005** | Refresh token rotation & reuse detection | P0 | Active session | `POST /api/v1/auth/refresh` + CSRF token | 1. Refresh session once (token A -> token B). 2. Replay old token A. | Step 1 succeeds (`200`) with new token B. Step 2 is rejected (`401`) and revokes active session family. | Blocked (B02) |
| **E2E-INT-006** | Suspended user immediate access revocation | P0 | `VIEWER` holds valid access JWT | `POST /api/v1/users/{id}/suspend` | 1. `ADMIN` suspends `VIEWER`. 2. `VIEWER` calls `GET /api/v1/identities` with previously issued JWT. | HTTP `401`/`403`; active status is enforced even for non-expired JWTs; all refresh sessions revoked. | Blocked (B02) |
| **E2E-INT-007** | Viewer field-level privacy & leakage prevention | P0 | Identity with full DOB (`1992-05-14`), gender, province | `GET /api/v1/identities`, `GET /api/v1/identities/{id}`, `GET /api/v1/identities/search` | 1. `VIEWER` lists, reads, and searches identities (including filter/sort attempts on DOB/gender/province). 2. `REVIEWER` reads active identity. | `VIEWER` sees only KID reference, names, birth year (`1992`), and operational metadata; full DOB/gender/province excluded and restricted filters rejected (`400`/`403`). `REVIEWER` sees active full record. | Blocked (B02/B03) |

### C. Name Comparison & NLP Integration (`React → NestJS → FastAPI`)

| ID | Title | Priority | Preconditions | Test Data / Request | Steps | Expected Result | Status |
|---|---|---|---|---|---|---|---|
| **E2E-INT-008** | Same-script Khmer & Latin name comparison (success) | P0 | Full stack up; active user | `{"firstName": "សុខ ដារ៉ា", "secondName": "សុខ តារា"}` and Latin pair `{"firstName": "Sokh Dara", "secondName": "Sok Dara"}` | 1. Submit via React UI or `POST /api/v1/names/compare`. | HTTP `200`, `{ "success": true, "data": { ... } }` with numeric `score`, `method: "levenshtein"`, `distance`, `maxLength`, `explanation`, `confidenceLevel` band; ordinary comparison is NOT persisted in DB or logged with raw names in audit logs. | Blocked (B02/B04/B06) |
| **E2E-INT-009** | Cross-script Khmer–Latin dictionary-assisted comparison | P0 | Full stack up; active user | `{"firstName": "សុខ ដារ៉ា", "secondName": "Sokh Dara"}` | 1. Submit via `POST /api/v1/names/compare`. | HTTP `200`; `method: "dictionary-assisted"`, `matchedVariant` / `dictionaryEntry` populated from actual FastAPI evidence; UI displays review signal disclaimer (not identity proof). | Blocked (B02/B06) |
| **E2E-INT-010** | Cross-script unavailable score (`score: null`) | P0 | Full stack up; active user | `{"firstName": "លន់ និល", "secondName": "Lon Nil"}` (or unmapped pair) | 1. Submit via React UI and `POST /api/v1/names/compare`. | HTTP `200`; `score: null`, `method: "unavailable"`, `confidenceLevel: null` (never fabricated as `0` or classified as Low/Medium/High); UI renders explicit "Unavailable" state. | Blocked (B04/B06) |
| **E2E-INT-011** | Input validation & security rejection | P0 | Full stack up; active user | Empty string `""`, >150 code points, `<script>alert(1)</script>`, numeric `"12345"`, unknown field `"extra": 1` | 1. Send each invalid payload to `POST /api/v1/names/compare`. | HTTP `400` (`VALIDATION_ERROR`) or `413` (`PAYLOAD_TOO_LARGE` for >16KB body); React renders validation error cleanly without XSS execution. | Blocked (B02/B04) |

### D. Unavailable NLP / Degraded Mode & Timeout Handling

| ID | Title | Priority | Preconditions | Test Data / Request | Steps | Expected Result | Status |
|---|---|---|---|---|---|---|---|
| **E2E-INT-012** | NLP service down — degraded comparison & health | P0 | FastAPI stopped; NestJS & Postgres running | `POST /api/v1/names/compare`, `GET /api/v1/system/health`, `GET /api/v1/identities/search?mode=exact` | 1. Stop FastAPI. 2. Call `GET /api/v1/system/health` (`ADMIN`). 3. Call `POST /api/v1/names/compare`. 4. Call exact identity search & list endpoints. | Health reports `degraded` (NLP down). `/names/compare` returns `503` (`NLP_UNAVAILABLE`) — never invents score. Auth, exact search, record management, reviews, and audit remain available. | Blocked (B02) |
| **E2E-INT-013** | NLP timeout & malformed upstream response | P0 | Mock/slow FastAPI (>10s) or invalid JSON response | `POST /api/v1/names/compare` | 1. Simulate >10s delay -> verify max 1 retry for transient failure, then `504` (`NLP_TIMEOUT`). 2. Simulate malformed FastAPI schema -> verify `502` (`NLP_BAD_RESPONSE`). | NestJS enforces 10s timeout per attempt, validates upstream schema, maps `502`/`504`, and never leaks internal URLs or stack traces. | Blocked (B02) |
| **E2E-INT-014** | Identity creation during NLP outage | P0 | FastAPI stopped; `ADMIN` logged in | `POST /api/v1/identities` | 1. Create valid identity while NLP is down. 2. Restart FastAPI. 3. Call `POST /api/v1/identities/{id}/recheck`. | Step 1 succeeds (`201`), saving record with `PENDING` duplicate check (no blocking). Step 3 runs duplicate check and updates candidate status. | Blocked (B02/B03) |

### E. Duplicate Detection, Human Review & Archive Lifecycle

| ID | Title | Priority | Preconditions | Test Data / Request | Steps | Expected Result | Status |
|---|---|---|---|---|---|---|---|
| **E2E-INT-015** | Duplicate submission & append-only human review (no auto-merge) | P0 | Two active identities; `REVIEWER` logged in | `POST /api/v1/duplicates`, `POST /api/v1/duplicates/{id}/reviews` | 1. Submit duplicate candidate pair. 2. Append `NEEDS_FURTHER_REVIEW` with justification. 3. Append `CONFIRMED_MATCH` with justification and expected version. 4. Inspect both identity records. | Both review decisions are persisted append-only (`GET /api/v1/duplicates/{id}/reviews` shows full history); neither identity record is merged, deleted, or mutated. | Blocked (B02/B03) |
| **E2E-INT-016** | Concurrent review submission conflict (`409`) | P0 | Unclaimed/claimed candidate at version `v` | Two `REVIEWER` sessions submitting `POST /api/v1/duplicates/{id}/reviews` with `version: v` | 1. Reviewer A submits decision with `version: v`. 2. Reviewer B submits decision with stale `version: v`. | Reviewer A succeeds (`200`/`201`). Reviewer B receives HTTP `409` (`CONFLICT`) and cannot silently overwrite Reviewer A's decision. | Blocked (B02/B03) |
| **E2E-INT-017** | Archive & restore excludes/includes record in matching | P0 | Active identity in candidate pair | `POST /api/v1/identities/{id}/archive`, `POST /api/v1/identities/{id}/restore` | 1. `ADMIN` archives identity. 2. `REVIEWER` searches/lists identities. 3. `ADMIN` creates new similar identity. 4. `ADMIN` restores identity. | Archived record hidden from `REVIEWER`/`VIEWER` and excluded from new duplicate matching, while historical review evidence remains accessible. Restore re-enables record. | Blocked (B02/B03) |

### F. Threshold Settings & Audit Logging

| ID | Title | Priority | Preconditions | Test Data / Request | Steps | Expected Result | Status |
|---|---|---|---|---|---|---|---|
| **E2E-INT-018** | Threshold validation & versioned update | P0/P1 | `ADMIN` logged in | `PUT /api/v1/settings/thresholds` (`mediumMin >= highMin` invalid; `mediumMin: 65, highMin: 85, duplicateMin: 80` valid) | 1. Submit invalid threshold (`mediumMin >= highMin`). 2. Submit valid threshold with reason. 3. Check `GET /api/v1/settings/thresholds/history`. | Invalid config rejected (`400`). Valid config activates immediately without restart, preserves prior review evidence, and records audit event. | Blocked (B02/B03) |
| **E2E-INT-019** | Audit log completeness & PII redaction | P0 | Auth, identity, review, and unauthorized actions performed | `GET /api/v1/audit-logs` (`ADMIN` vs `REVIEWER`) | 1. `REVIEWER` calls `GET /api/v1/audit-logs`. 2. `ADMIN` reads audit logs after login, failed login, identity create, review decision, and unauthorized access attempt. | `REVIEWER` gets `403`. `ADMIN` sees append-only events with actor, event ID, action, resource ID, timestamp, outcome, request ID — and **zero** raw passwords, JWTs, or ordinary comparison names. | Blocked (B02/B03) |
