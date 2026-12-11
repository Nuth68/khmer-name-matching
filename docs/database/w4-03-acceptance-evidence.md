# W4-03 acceptance evidence — database implementation

**Task:** W4-03 Complete Database Implementation (owner SOTH PICHPANHA)  
**Schema:** T293/T305 identity records  
**Date:** 2026-12-11  
**Data:** fictional fixture only
([`backend/test/fixtures/fictional-identity-records.sql`](../../backend/test/fixtures/fictional-identity-records.sql)).
No real student, patient or national identity data was used.

## Scope

W4-03 is the gap-closing pass over the T305 implementation. The schema,
migrations, fixture and NestJS connection configuration already existed from
T293/T305. The verified gap was the absence of repeatable acceptance evidence
that proves the acceptance criteria on a clean database.

Added in this pass:

| File | Purpose |
|---|---|
| `backend/scripts/verify-database.sql` | Structural, relational, constraint and seed assertions |
| `backend/scripts/database-acceptance.sh` | Recreates a disposable database, migrates, seeds and runs the assertions |
| `backend/scripts/verify-pool.mjs` | Boots the NestJS module context and queries the schema through `PG_POOL` |
| `backend/package.json` | Adds the `db:acceptance` script |

No approved table, constraint or index name was changed. `M001`–`M003` remain
the applied migration set.

## Environment

| Item | Value |
|---|---|
| PostgreSQL server | 18.7 (Ubuntu 18.7-0ubuntu0.26.04.1), system cluster on `localhost:5432` |
| Client tools | `psql`, `createdb`, `dropdb`, `pg_dump`, `pg_restore` 18.7 |
| Node.js | v24.22.3 |
| Auth | normal TCP/password role `zeno`; no credentials in this document |
| Disposable database | `khmer_name_matching_acceptance` |
| Working directory | `backend/` |

## Reproduce

```bash
cd backend
npm run db:acceptance

# or, with the PG* variables exported:
bash scripts/database-acceptance.sh
```

The script recreates `khmer_name_matching_acceptance`, applies the migrations,
loads the fictional fixture and runs `scripts/verify-database.sql`. The SQL
script performs its negative tests inside one transaction and rolls them back,
so the seeded database is not modified.

## 1. Migrations on a clean database

```text
== 1. Recreate disposable database: khmer_name_matching_acceptance
== 2. Apply versioned migrations

apply   M001_core_identity.sql
apply   M002_comparison_evidence.sql
apply   M003_review_workflow.sql
3 applied, 0 already applied (3 versioned migrations found).
```

Re-running is idempotent:

```text
skip    M001_core_identity.sql
skip    M002_comparison_evidence.sql
skip    M003_review_workflow.sql
0 applied, 3 already applied (3 versioned migrations found).
```

## 2. Fictional seed data

```text
== 3. Load fictional seed data
BEGIN
INSERT 0 1
INSERT 0 2
INSERT 0 2
INSERT 0 4
INSERT 0 1
INSERT 0 1
INSERT 0 1
COMMIT
```

Counts in the seeded database:

```text
        table_name         | rows
---------------------------+------
 app_users                 |    2
 identity_match_candidates |    1
 identity_names            |    4
 identity_records          |    2
 identity_review_decisions |    1
 name_comparison_results   |    1
 organizations             |    1
 schema_migrations         |    3
(8 rows)
```

## 3. Schema and relationship inventory

The assertions report:

```text
PASS  all 8 required tables exist
PASS  all required constraints and foreign keys exist
PASS  all 16 approved indexes exist
PASS  all mutable tables have updated_at triggers
PASS  review decisions have no updated_at (append-only design)
PASS  comparison evidence has no updated_at (append-only evidence)
PASS  schema_migrations records 3 migrations
PASS  schema_migrations versions are 1, 2, 3
PASS  schema_migrations filenames are recorded
```

Measured inventory in the acceptance database:

| Object | Count |
|---|---:|
| Public base tables | 8 |
| Primary keys | 8 |
| Foreign keys | 15 |
| `CHECK` constraints | 39 |
| `UNIQUE` constraints | 6 |
| Public indexes | 30 |
| `updated_at` triggers | 3 |

The foreign keys include the tenant-safe composite relationships:
`identity_match_candidates(organization_id, left/right_record_id)` and
`identity_review_decisions(organization_id, candidate_id/reviewer_id)`.

## 4. Invalid data is rejected

29 negative cases were executed. Each expects a specific PostgreSQL SQLSTATE:

| Case | Expected | Result |
|---|---|---|
| Invalid organization code format | `23514` | PASS |
| Invalid `app_users.role` | `23514` | PASS |
| Invalid `identity_records.status` | `23514` | PASS |
| Invalid `external_ref` format | `23514` | PASS |
| Future `date_of_birth` | `23514` | PASS |
| Invalid `gender` | `23514` | PASS |
| Duplicate `external_ref` in one organization | `23505` | PASS |
| Name with leading whitespace | `23514` | PASS |
| Name with control characters | `23514` | PASS |
| `name_type`/`is_primary` mismatch | `23514` | PASS |
| Second primary name for one record | `23505` | PASS |
| Name validity window end before start | `23514` | PASS |
| Scored method with `NULL` score | `23514` | PASS |
| `unavailable` method with a score | `23514` | PASS |
| `dictionary_entry` not a JSON object | `23514` | PASS |
| Empty comparison explanation | `23514` | PASS |
| Candidate left record equals right record | `23514` | PASS |
| Candidate linking a record from another organization | `23503` | PASS |
| Second open candidate for the same unordered pair | `23505` | PASS |
| Invalid candidate `match_status` | `23514` | PASS |
| Candidate `overall_score` above 100 | `23514` | PASS |
| `score_breakdown` not a JSON object | `23514` | PASS |
| Invalid review decision | `23514` | PASS |
| Empty review reason | `23514` | PASS |
| Reviewer from another organization | `23503` | PASS |
| Candidate from another organization | `23503` | PASS |
| `evidence_reference` longer than 512 | `23514` | PASS |
| Missing `reviewer_id` | `23502` | PASS |
| Deleting a reviewer with review history | `23001` | PASS |

## 5. Positive relationship and trigger checks

```text
PASS  identity_records updated_at trigger fires on update
PASS  identity_names updated_at trigger fires on update
PASS  identity_match_candidates updated_at trigger fires on update
PASS  deleting a record cascades to its candidate rows
PASS  deleting a candidate cascades to its review decisions
```

The reviewer `ON DELETE RESTRICT` rule also proves that review history protects
the actor row from deletion, while record and candidate deletion follow the
documented `CASCADE` rules.

## 6. NestJS connection and application checks

The acceptance script builds the app, then resolves `PG_POOL` from a NestJS
application context and runs queries through it:

```text
== 5. Verify the NestJS PG_POOL provider against the migrated schema
PASS  PG_POOL connected to khmer_name_matching_acceptance: 8 tables, 3 migrations, 1 review decision
```

Application checks:

```text
npm run lint   -> no findings
npm test       -> 3 files, 13 tests passed
npm run build  -> success
```

## Acceptance criteria

| Criterion | Evidence | Result |
|---|---|---|
| Migrations execute on a clean database | 3 migrations applied; re-run skips all 3 | PASS |
| Required tables and relationships exist | 8 tables, 15 FKs, composite tenant FKs, 30 indexes | PASS |
| Invalid data rejected by constraints | 29 negative cases with expected SQLSTATE | PASS |
| Fictional seed data loads | 8-table fixture loaded; counts asserted | PASS |
| Connection configuration | `PG_POOL` queried the migrated schema through the NestJS module context | PASS |
| Role/review/audit storage | restricted roles, reviewer FK, decision/audit fields, append-only shape | PASS |

## Residual scope

- **Audit logging is a W6 item.** T365 schedules “Human review, audit logging”
  for W6. W4-03 verifies the review-decision audit fields (`reviewer_id`,
  `decision`, `reason`, `decided_at`, `evidence_reference`) and the absence of
  `updated_at`; it does not add a separate audit-log table.
- **Decision immutability is an application rule for now.** The design says to
  insert a new decision instead of updating or deleting one. No mutation-blocking
  trigger was added in W4-03 because that would be a new schema behaviour outside
  the approved `M001`–`M003` DDL. Track it with the W6 review/audit workflow if a
  database-level guard is required.
- **Real data is still out of scope.** Only the fictional fixture was loaded;
  retention, encryption at rest and least-privilege production roles remain
  approval items from T305.
