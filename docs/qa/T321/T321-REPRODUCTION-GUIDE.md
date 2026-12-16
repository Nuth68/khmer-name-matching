# T321 Reproduction Guide

From the repository root:

```bash
python3 tests/qa/t321/run_t321.py
```

Individual suites:

```bash
python3 tests/qa/t321/run_t321.py --suite datasets
python3 tests/qa/t321/run_t321.py --suite algorithm
python3 tests/qa/t321/run_t321.py --suite evaluation
python3 tests/qa/t321/run_t321.py --suite regressions
python3 -m unittest discover -s tests/qa/t321 -p 'test_*.py' -v
```

The runner writes evidence to `docs/qa/T321/evidence/` by default. Each run
uses a fresh UTC `run-*` directory, preventing stale evaluation reuse. To avoid
writing generated evidence into the checkout:

```bash
python3 tests/qa/t321/run_t321.py --evidence-dir /tmp/t321-evidence
```

Runtime suites require the repository's declared Node/Python dependencies and
an authorized isolated Docker environment. The runner does not start or clean
containers.
