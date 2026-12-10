# T310 — Integration test results

**Execution:** 10 December 2026 ICT | **QA:** SOKHOM PANHA  
**Baseline:** `aa96384aa0fbdfa3efd3b86a89a4de45be8473e5` (local HEAD and origin/main matched; clean tracked working tree).

## Environment and evidence

Node 24.14.0, npm 11.9.0, Python 3.13.5, Docker 29.7.2, Compose 5.1.0. React 127.0.0.1:5173, NLP 127.0.0.1:8000, NestJS wildcard port 3001. Port 3000 was occupied by an unrelated application; its responses were discarded. Evidence consists of user terminal outputs, read-only source inspection, manual screenshots and Playwright archives `T310-browser-evidence.tar.gz` and `T310-outage-evidence.tar.gz` (not included in documentation ZIP). Browser runs 16:39:09Z and 16:47:44Z. Recovery 16:51:17Z. No application source changes observed.

## Execution results

| IDs | Actual evidence | Verdict |
|---|---|---|
| D01–03 | Docker/daemon/Compose available | PASS |
| D04–05 | No tracked Dockerfile/Compose; config command reports no configuration | FAIL / BLOCKED |
| B01–05 | 348 packages added; build and lint pass; unit 1/1; starter E2E 3/3 | PASS with engine warnings |
| B06–07 | Full audit 7 findings (4 low, 1 moderate, 2 high); production audit 0; Node below dependency requirement 24.15.0 on 24.x | FAIL / WARNING |
| B08–09 | NestJS starts on 3001; GET root 200 Hello World | PASS |
| B10–12 | Health, comparison and login routes each 404 | FAIL |
| B13 | Identities route 404; Week 5 feature | NOT READY; authorization test blocked |
| F01–05 | Install/build pass; full and production audit 0; JS 837.28 kB (gzip 238.10 kB), >500 kB warning | PASS with warning |
| F06–08 | Root 200; proxy health 200 uvicorn; proxy comparison 200 score 100 | PASS connectivity only |
| F09 | Vite proxy targets Python; comparison page calls local function | FAIL architecture |
| N00 | Initial pip check pass; 12/16 tests pass; after installing declared requirements pip check pass and 16/16 tests pass | PASS after environment correction |
| N01–04 | NLP startup and health pass; Khmer pair score 2 hybrid-xgboost; cross-script pair 100 dictionary-assisted | PASS functional; contract mismatch remains |
| N05 | Empty name 200, null score | FAIL |
| N06 | Numeric name 400 | PARTIAL: rejected, draft expects 422 |
| N07 | 150 characters accepted 200 | PASS |
| N08 | 151 characters accepted 200 | FAIL |
| N09 | 1001 characters rejected 413 | PARTIAL: wrong boundary/status |
| N10 | Whitespace accepted 200, null score | FAIL |
| N11–12 | Missing/extra fields rejected 400 | PARTIAL: draft status mismatch |
| N13 | Invalid characters accepted 200, score 0 | FAIL against public validation |
| UI01–05 | Dashboard rendered manually; counts/charts not DB verified | PASS rendering only |
| UI08–14 | Khmer/Latin labels and score shown; explanation/method/disclaimer not visible in tested result | PARTIAL / FAIL explainability |
| UI18–20 | Browser scores 79%, 89%, 100%; no captured API calls | PASS display / FAIL authoritative integration |
| UI21 | Empty submit disabled | PASS |
| UI22 | Invalid characters produce 0% | FAIL |
| UI23–24 | Clear inputs and result (normal screenshot); swap works | PASS |
| R01–03 | Port 8000 stopped; direct curl refused; Vite health 502 | PASS outage detection |
| R04 | NestJS dependency error handling absent | BLOCKED |
| R05–06 | Browser still scores during outage | FAIL |
| R07–09 | Direct health, proxy health and comparison all 200 after restart; score 100 | PASS component recovery |
| R10 | NestJS-managed recovery | BLOCKED |
| P01–12 | Keyword scan, storage and exposure review | See security findings; not full privacy assurance |
| C01 | Redocly: 0 errors, 5 warnings | PASS with warnings |
| I01–05 | No complete Compose, DB, auth/RBAC, authoritative integration or later review workflow evidence | BLOCKED / later scope |

## Automated test detail

Initial Python failures: cross-script hybrid score unavailable, hard-negative score unavailable, same-script method not hybrid, swapped/honorific score 9 below expected 80. Model artifact present but ML dependencies absent; installed declared requirements (including joblib, xgboost-cpu, scikit-learn), then all 16 tests passed. No retraining or source change. Combined NestJS and Python automated tests: initially 16/20, finally 20/20. These are component/starter tests, not full-system coverage or model accuracy validation.

## Browser outage comparison

| Scenario | Normal | Offline |
|---|---:|---:|
| Khmer–Khmer | 79% | 79% |
| Latin–Latin | 89% | 89% |
| Identical | 100% | 100% |
| Khmer–Latin | 100% | 100% |
| Invalid characters | 0% | 0% |
| Captured network entries / runtime errors | 0 / 0 | 0 / 0 |

Both reports mark dashboard automation UNVERIFIED because the locator selected a hidden span and timed out. Manual dashboard rendering is separate evidence. Browser score rows are OBSERVED, not automated assertions of correctness. Source grep confirms `NameComparisonPage.tsx:513` calls its local `compareNames`; the API utility uses `/api/compare`. No captured requests alone would not establish architecture, but source and outage behavior corroborate it. Khmer pair UI 79% versus direct NLP 2% is a 77-point discrepancy for the tested pair. No conclusion about which score is accurate. Firefox file-link console error was observed once; cause and reproducibility unverified.

## Contract and limitations

Public/internal lint warnings: missing license twice, localhost server twice, health missing 4xx once. Internal draft differs from runtime in max length, method enum, dictionaryEntry shape and validation statuses. T367 owner approval remains pending. No full integration, authentication, RBAC, PostgreSQL or Docker acceptance was demonstrated. No production penetration test or model quality acceptance performed. See security findings for consolidated corrective actions.
