# T321 Test Plan and Coverage

This final consolidation covers the actual Phase 3–6 executions, not only the
repository runner. Evidence uses fictional fixtures and the isolated external
configuration:

- Gateway: `127.0.0.1:8082`
- Backend: `127.0.0.1:3002`
- NLP: internal Docker port `8000`
- Compose project: `kid-t321`
- Browser environment: `/home/sudoku/kid-qa-t321/.qa-venv`, Playwright 1.66.0
- Chromium: 160.0.8195.19

Phase coverage included backend unit/build/E2E, frontend build/typecheck/CSV
tests, dependency audits, local and Docker NLP regression, XGBoost validation
and held-out evaluation, API health/comparison/validation/identity listing,
database count integrity, and browser navigation/search/error workflows.

The repository runner under `tests/qa/t321/` remains a separate,
dependency-light diagnostic runner. It did not automatically reproduce the
external Phase 3–6 commands; the external evidence paths are authoritative for
this report.

Raw and adjusted totals are consolidated in [T321-QA-SUMMARY.md](T321-QA-SUMMARY.md).
Blocked and deferred workflows are listed in [T321-FUNCTIONAL-TEST-RESULTS.md](T321-FUNCTIONAL-TEST-RESULTS.md).
