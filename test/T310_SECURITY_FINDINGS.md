# T310 — Security findings and consolidated corrective actions

**Date:** 10 December 2026 ICT | **Reviewer:** SOKHOM PANHA  
**Baseline:** `aa96384aa0fbdfa3efd3b86a89a4de45be8473e5`

Severity and ownership below are PM-review proposals, not team-approved assignments. Critical = blocks core acceptance; High = material security/integration gap; Medium/Low = controlled follow-up. IDs retain earlier references where practical; grouped IDs are not independent defects.

| Canonical ID (related IDs) | Severity / state | Evidence and corrective action | Proposed owner / task |
|---|---|---|---|
| DEF-001 | High / Open | No Compose/Dockerfile; implement reproducible stack and health checks | PICHPANHA / T368 |
| DEF-002 | High / Open | Dev audit 7 findings; minimatch, tmp, undici dependency chains; production audit 0. Review compatible updates, rerun audit; no forced breaking downgrade | PICHPANHA |
| DEF-003 | Medium / Open | Node 24.14.0 engine warning; align supported runtime and CI | PICHPANHA |
| DEF-004 | Low / Open | JS chunk >500 kB; review splitting | VINUTH |
| DEF-005–008 | Resolved locally | Four ML tests failed before declared requirements installed; all pass afterward. Reproduce in clean environment | LAIHENG |
| DEF-009–010 | High / Open | Silent model-load failure and inconsistent dependency declarations; align manifests, expose safe readiness failure | LAIHENG / T306 |
| DEF-011,020 | High / Open | Empty/whitespace and 151 chars accepted; enforce 1–150 after trim | LAIHENG / T296 |
| DEF-012–014 | High / Open | hybrid-xgboost enum, dictionaryEntry object, 400/413 vs draft 422; reconcile approved contract and implementation | LAIHENG / PANHA / T296,T367 |
| DEF-015 | High / Open | NestJS health 404; implement contract health | PICHPANHA / T304 |
| DEF-016 | Critical / Open | NestJS comparison 404; implement authoritative NLP integration and controlled 502/503/504 responses | PICHPANHA / T304 |
| DEF-017 | Critical / Open | Login 404; implement authentication and negative tests | PICHPANHA / T340 |
| DEF-018 | Later scope | Identities 404; Week 5 CRUD not a standalone W4 defect; protected route retest pending | PICHPANHA / T315 |
| DEF-019,025,027–029,031 | Critical / Open | Local UI scoring, direct Python proxy, legacy utility endpoint and incomplete method types; outage scores unchanged. Route UI via NestJS, remove silent scoring, align response types, show unavailable state | VINUTH with PICHPANHA/LAIHENG / T302,T304 |
| DEF-021,026 | High / Open | Invalid characters accepted by UI/NLP; enforce public validation at NestJS and UI; align internal rules | PICHPANHA / VINUTH / LAIHENG |
| DEF-022–023 | High / Open | Tested UI lacks visible method/explanation and human-review disclaimer; render authoritative evidence and warning | VINUTH / T302 |
| DEF-024 | Low / Unverified | One Firefox file-link error; reproduce before treating as defect | VINUTH |
| DEF-030 | High / Open | NestJS wildcard listener; restrict local dev binding and verify firewall before exposure | PICHPANHA |
| DEF-032 | High / Review | Observe instrumentation configured; redaction/transmission not verified, placeholder credentials observed; review telemetry configuration and data minimization | PICHPANHA / PANHA |
| DEF-033 | Medium / Review | Python CLI/result print statement may contain names; inspect execution context and redact as needed; no runtime leak established | LAIHENG |
| DEF-034–037 | High / Open | No keyword evidence of security headers, CORS policy, rate limiting or global validation; implement and test explicit policies | PICHPANHA |
| DEF-038 | High / Pending auth | CSRF controls not found; validate actual refresh-cookie flow after implementation | PICHPANHA / T340 |
| SEC-RBAC | Critical / Blocked | No auth guards or role enforcement demonstrated; implement Admin/Reviewer/Viewer matrix | MONIROM / T341 |
| INT-DB | Critical / Blocked | No PostgreSQL integration/migrations demonstrated; verify persistence and access boundary | PICHPANHA / T372 |
| QA-E2E | High / Blocked | Starter tests only; execute full integration and security suite after fixes | PANHA / T310 |

## Privacy review evidence

P01–03: grep found ObserveModule/ObserveInstrument and Python print statements in name_similarity, evaluation, plotting and training scripts. No explicit frontend logging found by scan. P04–05: App.tsx localStorage keys `km-sidebar-collapsed` and `km-sidebar-language` only in scanned matches. P06–12: no matches for helmet, enableCors, rateLimit, Throttler, ValidationPipe, Csrf, AuthGuard or JwtGuard. These keyword results are not exhaustive proof of absence. No sensitive leakage demonstrated; external telemetry, third-party font requests, retention, redaction and actual network exposure not verified. Dashboard counts are not verified records; label demo data clearly.

## Release safeguards

Use fictional/authorized data; do not expose wildcard development listener externally. No automatic merges. Require authenticated role checks, secure token/cookie lifecycle, request validation, rate limiting, approved CORS/CSRF, audit trail and redacted logs before external access. Verify DB and NLP private boundaries, dependency health and controlled failures. Retest each canonical finding with commit and evidence; PM approves closure. Later review/audit features remain scheduled work, not falsely accepted here.
