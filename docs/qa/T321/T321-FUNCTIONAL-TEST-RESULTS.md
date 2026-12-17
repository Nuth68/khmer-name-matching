# T321 Functional Test Results

## Phase 03 — backend/frontend

| Check | Result | Actual evidence |
|---|---|---|
| Backend unit tests | PASS after dependency installation | Final retest: 41/41 tests |
| Backend compilation | PASS after dependency installation | Final `nest build` succeeded |
| Backend E2E | PASS | 6/6 tests; test harness/mock module, not live PostgreSQL integration |
| Frontend production build | PASS | Vite build succeeded |
| Frontend TypeScript | FAIL | TS2322 in `src/utils/csvImportValidation.test.ts` (`Uint8Array<ArrayBufferLike>` vs `BlobPart`) |
| Frontend CSV unit tests | PASS | 4/4 |
| Backend development audit | FAIL | 7 vulnerabilities: 4 low, 1 moderate, 2 high; affected chains include minimatch, tmp and undici; forced upgrade not applied |
| Backend production audit | PASS | 0 vulnerabilities |
| Frontend development audit | PASS | 0 vulnerabilities |
| Frontend production audit | PASS | 0 vulnerabilities |

Initial backend failures were missing `pg`/`dotenv`; installation and final
retests corrected the environment. The remaining TypeScript and development-
audit findings are distinct. Backend E2E was not a live PostgreSQL test.

## Phase 04 — NLP/model

Local NLP regression: **24/25 PASS**. Docker NLP regression: **24/25 PASS**.
The shared failure is the null-versus-zero assertion: the approved contract
requires unavailable evidence to be `null`, while the loaded model returned
score `0`. This remains unresolved pending implementation/test alignment.

## Phase 05 — integrated testing

- Backend, gateway and NLP health: PASS.
- Khmer–Khmer, Latin–Latin and Khmer–Latin valid comparisons: **0/3 PASS**;
  all returned HTTP 400 / `Not Found`.
- Invalid-input validation: 5/5 PASS.
- Identity listing: 6/6 assertions PASS.
- Database fixture scope, baseline, after-testing and count integrity: PASS;
  counts remained `identity_records=2`, `identity_names=4`.

Verified route mismatch: public NestJS `/api/v1/names/compare`; NestJS
internal adapter `/api/v1/names/compare`; actual FastAPI `/api/compare`. The
public route must remain unchanged. Missing upstream routing was also mapped
to validation/400 instead of the expected upstream gateway classification.

Blocked workflows: identity creation, detail, update, archive, restore,
intelligent search, duplicate detection, human review, role permissions and
database write persistence. Deferred: CSV import and CSV export. See external
`blocked-workflows.csv`.

## Phase 06 — browser E2E

- Playwright environment and browser smoke: PASS.
- Control inventory: PASS.
- Duplicate navigation: historical timeout, then PASS after locator correction.
- Records/search: 1/5 PASS; reference, Khmer and Latin searches failed because
  rendered records are fixture-backed rather than database records.
- Comparison error handling: 6/6 PASS.
- Database counts: unchanged and integrity check PASS.
- Ten screenshots generated.

Successful error handling does not establish successful name matching; duplicate
page rendering does not establish duplicate accuracy or review persistence.
The original navigation timeout remains historical evidence, not a confirmed
product defect.

The raw and adjusted pass rates exclude both blocked workflows and deferred
workflows; those categories are reported separately and are not silently
counted as passes.
