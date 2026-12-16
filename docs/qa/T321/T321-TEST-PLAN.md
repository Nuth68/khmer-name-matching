# T321 Test Plan and Coverage

The QA runner covers its own self-tests, dataset integrity, existing Python
algorithm tests, fresh baseline evaluation, dynamic route inventory, read-only
NestJS/NLP API smoke workflows when services are already running, and
availability of backend/frontend/container/database/browser prerequisites.

Required but currently unavailable or absent: identity create/read/update/
archive/restore, intelligent search, duplicate persistence and review,
authentication/RBAC, CSV API integration, database-backed end-to-end tests,
and browser tests. These are classified in the result evidence rather than
represented by mocked passes.

Test data is fictional and comes from `data/samples/fictional_pairs.csv` and
the repository's fictional database fixture. The runner is non-destructive and
does not install packages, start services, write records, or reuse stale
evaluation output. Mandatory blocked suites produce exit code 2.
