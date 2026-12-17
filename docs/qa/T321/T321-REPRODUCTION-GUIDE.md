# T321 Reproduction and Evidence Guide

## External Phase 3–6 execution

The completed evidence was run separately from the repository runner using:

- branch/commit: `sokhompanha` / `c9a237cd74d9b6eae9f3ab349089a49bf90d6059`;
- gateway `127.0.0.1:8082`;
- backend `127.0.0.1:3002`;
- internal NLP port `8000`;
- Compose project `kid-t321`;
- Python/Playwright environment `/home/sudoku/kid-qa-t321/.qa-venv`.

Primary evidence directories:

```text
/home/sudoku/kid-qa-t321/evidence/phase03-20261216-233354
/home/sudoku/kid-qa-t321/evidence/phase04-20261216-234256
/home/sudoku/kid-qa-t321/evidence/phase05-20261216-234640
/home/sudoku/kid-qa-t321/evidence/phase06-20261216-235042
```

The complete 93-file inventory is
`/home/sudoku/kid-qa-t321/T321-EVIDENCE-INVENTORY.txt`. It remains external;
credentials, virtual environments, node modules, caches and unsanitized logs
were not copied.

## Repository runner

The repository runner is useful for dependency-light diagnostics but does not
automatically reproduce the external commands:

```bash
python3 tests/qa/t321/run_t321.py --suite datasets
python3 tests/qa/t321/run_t321.py --suite algorithm
python3 tests/qa/t321/run_t321.py --suite evaluation
python3 tests/qa/t321/run_t321.py --suite regressions
python3 tests/qa/t321/run_t321.py --evidence-dir /tmp/t321-evidence
python3 tests/qa/t321/run_t321.py
python3 -m unittest discover -s tests/qa/t321 -p 'test_*.py' -v
```

The external reports are authoritative for the final Phase 3–6 totals.

## Recoverable Phase 03–06 commands

The evidence captures outputs, not a complete shell transcript. The following
commands are recoverable from package scripts, log headers and the repository
documentation:

```bash
cd backend
npm ci
npm test
npm run build
npm run test:e2e

cd ../web
npm run build

cd ../matching-algorithm
python3 -m unittest discover -s . -p 'test_*.py' -v
python3 run_baseline_eval.py --outdir /home/sudoku/kid-qa-t321/evidence/phase04-20261216-234256/evaluation
```

The dependency audit output is recorded separately as backend/frontend full
and production-only audit logs; the exact audit shell lines were not captured
in the evidence transcript. The frontend typecheck output is captured, but its
exact command was not recorded. Phase 05 API checks and read-only database
count checks are represented by their evidence logs and CSV results; their
exact shell commands were not recorded. Phase 06 Playwright execution is
represented by `playwright-environment.log`, browser logs and ten screenshots;
the exact invocation was not recorded. These commands are therefore not
claimed as a single reproducible external runner.

The isolated environment used Compose project `kid-t321`, gateway
`127.0.0.1:8082`, backend `127.0.0.1:3002`, internal NLP port `8000`, and
`/home/sudoku/kid-qa-t321/.qa-venv`. A future rerun must use fictional data,
read-only count checks where applicable, and explicitly retest reverse-proxy
recovery after service restart.
