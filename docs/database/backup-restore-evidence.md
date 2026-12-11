# Backup and restore evidence — T293 identity records

**Date:** 2026-12-11  
**Scope:** versioned migration + dump/restore round trip for the identity
records schema.  
**Data:** fictional fixture only
([`backend/test/fixtures/fictional-identity-records.sql`](../../backend/test/fixtures/fictional-identity-records.sql)).
No real student, patient or national identity data was used.

## Environment

| Item | Value |
|---|---|
| PostgreSQL server | 18.3 (Ubuntu 18.3-1), local cluster on port 55432 |
| `pg_dump` / `pg_restore` | 18.3 (Ubuntu 18.3-1) |
| Node.js | v24.22.3 |
| Working directory | `backend/` |
| Script under test | `scripts/backup-restore-test.sh` |

The local cluster used a Unix socket and trust authentication for the
throw-away verification databases; no password appears in this record.

## 1. Apply the versioned migrations to a fresh database

```bash
$ createdb khmer_name_matching_dev
$ PGDATABASE=khmer_name_matching_dev npm run db:migrate
...
Migrations directory: .../backend/migrations
apply   M001_core_identity.sql
apply   M002_comparison_evidence.sql
apply   M003_review_workflow.sql
3 applied, 0 already applied (3 versioned migrations found).
```

Re-running the same command is a no-op:

```text
skip    M001_core_identity.sql
skip    M002_comparison_evidence.sql
skip    M003_review_workflow.sql
0 applied, 3 already applied (3 versioned migrations found).
```

Recorded state:

```text
 version |           filename           |                             checksum                             |         applied_at
---------+------------------------------+------------------------------------------------------------------+----------------------------
       1 | M001_core_identity.sql       | cc7cb5d2c9ef0f0b00adb03b5eac5ed92dd1657d02c878d89dc962f6b5ceea72 | 2026-12-11 08:02:27.7825+07
       2 | M002_comparison_evidence.sql | ef2ff773f3e4ec9dead789dedebc9ea6a57294e92f8ec6cc534d64c20b97c83d | 2026-12-11 08:02:27.798791+07
       3 | M003_review_workflow.sql     | 431806c1c3b31df35175423d7aa673772d5ab94557f1ebeb5dba1be65ad2536a | 2026-12-11 08:02:27.809217+07
```

## 2. Fixture counts in the source database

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

## 3. Dump, restore into a fresh database, compare counts

Command:

```bash
$ npm run db:backup-restore:test
```

Captured output:

```text
> backend@0.0.1 db:backup-restore:test
> bash scripts/backup-restore-test.sh

== 1. Build and migrate a fresh source database: khmer_name_matching_backup_src

> backend@0.0.1 db:migrate
> nest build && node dist/database/migrate.js

Migrations directory: .../backend/migrations
apply   M001_core_identity.sql
apply   M002_comparison_evidence.sql
apply   M003_review_workflow.sql
3 applied, 0 already applied (3 versioned migrations found).
== 2. Load fictional fixture data
BEGIN
INSERT 0 1
INSERT 0 2
INSERT 0 2
INSERT 0 4
INSERT 0 1
INSERT 0 1
INSERT 0 1
COMMIT
== 3. Dump source database to a custom-format archive
dump size: 43312 bytes
== 4. Restore into a fresh database: khmer_name_matching_backup_restore
== 5. Verify row counts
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

-- restored database --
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

PASS: source and restored row counts match.
```

## 4. Row-level check on the restored database

```text
             candidate_id             | match_status | overall_score | decision |                                    reason
--------------------------------------+--------------+---------------+----------+-------------------------------------------------------------------------------
 66666666-6666-4666-8666-666666666666 | rejected     |         93.00 | rejected | Fictional only: dates of birth conflict (2003-05-15 vs 2004-01-12). No merge.
(1 row)

 script |    name_type    | full_name | is_primary
--------+-----------------+-----------+------------
 khmer  | primary         | សុខ ដារ៉ា   | t
 latin  | transliteration | Sok Dara  | f
(2 rows)
```

The restored candidate keeps its append-only reviewer decision (`rejected`), and
the Khmer/Latin name rows are intact with the expected primary flag. This
confirms the FK-heavy part of the schema survives the dump/restore round trip,
not just the table counts.

## 5. Result

- Migrations `M001`–`M003` apply cleanly to a fresh database and are idempotent
  on re-run.
- A custom-format `pg_dump` from the source database restores into a fresh
  database with `pg_restore --exit-on-error`.
- All eight table row counts match exactly, and the script exits non-zero on a
  mismatch.
- The check is repeatable with `npm run db:backup-restore:test`; setup steps are
  in [`postgresql-setup.md`](./postgresql-setup.md).
