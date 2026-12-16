# T321 Identity and Matching QA

This directory contains the repeatable T321 QA runner. It uses only the Python
standard library for orchestration, so it can still classify unavailable
backend, frontend and Docker suites when those tools are not installed or
accessible.

Run the applicable suite from the repository root:

```bash
python3 tests/qa/t321/run_t321.py
```

Useful options:

```bash
python3 tests/qa/t321/run_t321.py --suite datasets
python3 tests/qa/t321/run_t321.py --suite evaluation
python3 tests/qa/t321/run_t321.py --suite regressions
python3 -m unittest discover -s tests/qa/t321 -p 'test_*.py' -v
python3 tests/qa/t321/run_t321.py --evidence-dir /tmp/t321-evidence
```

The runner writes `summary.json`, `suite-results.csv`, and sanitized command
logs to a fresh UTC `run-*` directory in the selected evidence directory. It
never starts or removes services, changes databases, installs dependencies, or
modifies production code. Exit code 2 means a mandatory suite was blocked;
exit code 1 means an executed suite failed.

The current repository has no authentication/RBAC implementation and only a
read-only identity list endpoint. Those contract gaps are tested and reported;
the runner does not treat mock frontend data or missing endpoints as passing
integration coverage.
