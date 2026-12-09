# T367 validation and handoff — 2026-12-09

Read-only GitHub review of main: existing contract 38 operations, YAML 122460 characters. Local T291 baseline has matching size and operation inventory; byte-level identity with live GitHub not independently established. Extended local baseline to 47 public operations and 2 separate internal target operations. All 38 original operations and all original component schemas retained. YAML parsing, local reference resolution, unique operation IDs and response descriptions passed. Full OpenAPI standards lint not run: Redocly CLI unavailable in offline npm cache. No runtime tests or new team approvals. All operations explicitly proposed; do not interpret as implemented. Internal health path and response schema require owner confirmation. New CSV limits, admin-only permissions, preference field and aggregate definitions are proposed decisions.

## Before merging
Run from repository root:

```bash
npx --yes @redocly/cli lint docs/api/openapi-v1.yaml docs/api/openapi-internal-nlp.yaml
```

Resolve errors; record warnings, obtain team approval and verify real endpoints as implemented. Compare git diff against current main before committing. T367 remains In Progress until lint and approval are recorded. No GitHub or GICITC writes performed.
