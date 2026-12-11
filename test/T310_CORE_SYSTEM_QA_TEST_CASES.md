# T310 — Core system QA test cases

**Project:** K-ID / Wait Until Tomorrow  
**Owner:** SOKHOM PANHA (PM / QA)  
**Execution:** 10 December 2026 (ICT)  
**Baseline:** `aa96384aa0fbdfa3efd3b86a89a4de45be8473e5`

## Scope and oracle

T290 architecture, T291 public contract, T367 draft internal contract and T7 scope agreement govern this review. Draft contract discrepancies require owner confirmation; specification lint is not implementation acceptance. Use fictional or authorized data only. No automatic identity merge. Do not expose development services externally. Test locally before Docker/cloud acceptance.

## Test matrix

Each row specifies an executable check and expected outcome. Results are in the companion integration report. PASS means only the stated check passed; BLOCKED means a prerequisite is absent.

| IDs | Procedure | Expected outcome |
|---|---|---|
| D01–03 | Check Docker version, daemon and Compose | Tools available |
| D04–05 | `docker compose config --quiet`; start stack if valid | Valid config; healthy integrated services |
| B01–05 | Backend `npm ci`, build, lint, unit and E2E scripts | Install/build/lint and tests succeed |
| B06–07 | `npm audit`; `npm audit --omit=dev`; inspect engine warnings | No unresolved unacceptable vulnerabilities; supported Node version |
| B08–09 | Start NestJS on free port 3001; GET `/` | Startup and greeting succeed |
| B10–11 | GET `/api/health`; POST `/api/v1/names/compare` | Health and contract-compliant comparison via NestJS |
| B12 | POST `/api/v1/auth/login` with fictional invalid credentials | Controlled authentication rejection, not missing route |
| B13 | GET `/api/v1/identities` without token | Protected route rejects unauthorized access when implemented (Week 5 scope) |
| F01–05 | Frontend install, build, full and production audit; inspect bundle warning | Successful build; no audit findings; review large chunks |
| F06–09 | GET Vite root, health and comparison proxy; inspect routing | UI available; comparison routed through NestJS, not direct NLP |
| N00 | Python `pip check`; `python -m unittest discover` | Dependencies consistent; all tests pass |
| N01–04 | Start FastAPI on loopback; health; Khmer–Khmer and Khmer–Latin comparisons | Healthy service; explainable response, no identity assertion |
| N05–06 | Empty name; numeric name | Reject invalid input |
| N07–13 | 150, 151, 1001 characters; whitespace; missing field; extra field; `@#$123` | Accept valid 150; reject invalid inputs; contract error status/schema |
| UI01–05 | Open dashboard and inspect cards/charts | Render without crash; demo data distinguished from verified records |
| UI08–14 | Enter Khmer and Latin pair; compare; inspect score, script, explanation, method and disclaimer | Explainable authoritative result, human review required |
| UI18–20 | Khmer pair, Latin pair, identical names | Render results consistent with authoritative API |
| UI21–24 | Empty, invalid characters, clear, swap | Disable empty; reject invalid; clear inputs/result; swap correctly |
| R01–03 | Stop only FastAPI; check port; curl direct and proxy health | Direct connection refused; proxy reports failure |
| R04–06 | During outage, call NestJS comparison and run browser suite | Standard 503 for unavailable dependency; no silent local score |
| R07–10 | Restart FastAPI; check direct/proxy health and comparison; check NestJS recovery | Healthy services; authoritative comparison restored |
| P01–05 | Scan logging/telemetry and browser storage | No sensitive data persisted or transmitted without approved controls |
| P06–12 | Inspect headers, CORS, rate limits, validation, auth guards, RBAC, CSRF | Required controls implemented and tested before exposure |
| C01 | Redocly lint public/internal OpenAPI | Zero errors; warnings reviewed |
| I01–04 | Compose startup; React→NestJS→NLP; PostgreSQL connectivity/migrations; authorized role matrix | All integrated checks pass with evidence |
| I05 | Inspect review workflow and audit evidence when available | No automatic merge; decisions require authorized human review (later scope) |

## Retest protocol

Record commit, dependency versions, exact inputs, status, sanitized response, actual outcome and evidence path. Run the same fictional pairs against UI and authoritative API; compare score, method and explanation. Exercise missing/expired tokens, wrong role, invalid input, upstream timeout/unavailable/invalid response, and DB outage after implementation. Test cookie/CSRF, CORS and rate limits with the actual auth flow. Do not treat a starter greeting test or direct NLP call as end-to-end acceptance. Stop only test-owned processes. PM reviews evidence and closes defects after retest.
