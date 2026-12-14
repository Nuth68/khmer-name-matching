# PostgreSQL setup for identity records (T293/T305)

Repeatable local setup for the identity-record schema. The schema is applied by
three versioned migrations in `backend/migrations/` (`M001`–`M003`) through a
small NestJS-side runner. `M004`/`M005` remain deferred as documented in
[`identity-records-schema.md`](./identity-records-schema.md).

> **Data safety.** Use fictional records only. Do not load real student,
> patient or national identity data into a local or shared prototype database.
> Never commit credentials. `backend/.env.example` documents variable names
> only; `backend/.env` is git-ignored.

> **Docker alternative.** To run PostgreSQL together with NestJS, React and
> FastAPI, use the Compose stack in
> [`../development/docker-compose.md`](../development/docker-compose.md). The
> manual steps below remain useful for debugging individual services.

## 1. Prerequisites

- PostgreSQL 15 or newer (server and client tools `psql`, `pg_dump`,
  `pg_restore`, `createdb`, `dropdb`).
- Node.js and npm; run commands from `backend/`.
- A PostgreSQL role that can create the local database. The backup/restore
  check also needs permission to create and drop two throw-away databases.

## 2. Start PostgreSQL locally

### Option A — system service (Ubuntu/Debian)

```bash
sudo apt update
sudo apt install postgresql postgresql-client
sudo systemctl enable --now postgresql

# Create a role with a password (prompted), a default database and the project
# database. Skip createuser if the role already exists.
sudo -u postgres createuser --createdb --pwprompt zeno
sudo -u postgres createdb --owner=zeno zeno
sudo -u postgres createdb --owner=zeno khmer_name_matching
```

This setup uses normal TCP/password authentication: `PGHOST=localhost`,
`PGPORT=5432`, `PGUSER=zeno`, `PGPASSWORD` set in your local `backend/.env`, and
`PGDATABASE=khmer_name_matching`. Verify the role over TCP:

```bash
psql -h localhost -U zeno -d khmer_name_matching -c "select current_user;"
```

If the role already exists, set or reset its password with:

```bash
sudo -u postgres psql -c "\password zeno"
```

Keep the password only in your local `backend/.env` or environment; never in
this document or source control.

### Option B — isolated test cluster (alternative, not normal app setup)

Use Option A for standard TCP/password access. This option is only for running
the migrations and backup check without creating a system role. Use the
PostgreSQL binaries from your installation or distribution and keep the data
directory outside the repository.

```bash
export PGBIN=/path/to/postgresql/bin
export PGDATA=/tmp/khmer-pg-data

"$PGBIN/initdb" -D "$PGDATA" -U "$USER" --auth=trust --encoding=UTF8 --locale=C.UTF-8
"$PGBIN/pg_ctl" -D "$PGDATA" \
  -o "-p 55432 -k /tmp -c listen_addresses=''" \
  -l "$PGDATA/server.log" start

export PGHOST=/tmp PGPORT=55432 PGUSER="$USER"
"$PGBIN/createdb" khmer_name_matching
```

`--auth=trust` and a Unix socket in `/tmp` are for a throw-away local cluster
only. Stop it with `"$PGBIN/pg_ctl" -D "$PGDATA" stop`.

## 3. Environment variables

Copy the template once and fill in local-only values:

```bash
cd backend
cp .env.example .env
```

| Variable | Required | Default | Purpose |
|---|---|---|---|
| `DATABASE_URL` | No | unset | Full connection URI. Takes precedence over `PG*`. Never commit a real URI. |
| `PGHOST` | No | `localhost` | Database host or Unix-socket directory. |
| `PGPORT` | No | `5432` | Database port. |
| `PGUSER` | No | libpq default (OS user) | Database role. |
| `PGPASSWORD` | No | unset | Role password; local `.env` only. |
| `PGDATABASE` | No | `khmer_name_matching` | Database name. |
| `PGSSLMODE` | No | `disable` | `disable`, `require`, `verify-ca` or `verify-full`. |
| `MIGRATIONS_DIR` | No | `backend/migrations` | Directory the migration runner scans. |
| `PORT` | No | `3000` | NestJS HTTP port. |
| `OBSERVE_APP_KEY` / `OBSERVE_APP_SECRET` | No | unset | Optional NestJS Observe credentials; not needed for local database work. |

`DATABASE_URL`, when present, wins over the discrete `PG*` values. Blank values
are treated as unset. The NestJS `ConfigModule` loads `backend/.env`; the
migration CLI loads it too, and the `npm run db:*` helper scripts load it through
`scripts/with-env.mjs` (exported variables still win). The same file therefore
works for the app, migrations, seeding and the backup check.

## 4. Apply the versioned migrations

```bash
cd backend
npm install
npm run db:migrate
```

Expected first run:

```text
Migrations directory: .../backend/migrations
apply   M001_core_identity.sql
apply   M002_comparison_evidence.sql
apply   M003_review_workflow.sql
3 applied, 0 already applied (3 versioned migrations found).
```

The runner:

- creates `schema_migrations(version, filename, checksum, applied_at)`;
- applies `M###_*.sql` files in numeric order, one transaction per file;
- records a SHA-256 checksum and takes a PostgreSQL advisory lock;
- skips already-applied files on re-run and fails if an applied file changed.

Re-running is safe and prints `0 applied, 3 already applied`. Check state with:

```bash
psql -P pager=off -c "SELECT version, filename, applied_at FROM schema_migrations ORDER BY version;"
```

To add a migration, create the next number, for example
`backend/migrations/M004_optional_evidence.sql`. Do not edit an applied file;
add a new migration instead. `M004`/`M005` stay deferred until they are
approved in the design document.

## 5. Load fictional records and verify counts

```bash
cd backend
npm run db:seed:demo
psql -v ON_ERROR_STOP=1 -P pager=off -f scripts/identity-counts.sql
```

If you configure only `DATABASE_URL`, the helper uses it automatically; with
`PG*` variables it connects normally. Both are read from `backend/.env` (or the
shell environment). Equivalent manual commands:

```bash
# DATABASE_URL configuration
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f test/fixtures/fictional-identity-records.sql

# PG* configuration
psql -v ON_ERROR_STOP=1 -f test/fixtures/fictional-identity-records.sql
```

Expected counts after the fixture:

| Table | Rows |
|---|---:|
| `schema_migrations` | 3 |
| `organizations` | 1 |
| `app_users` | 2 |
| `identity_records` | 2 |
| `identity_names` | 4 |
| `name_comparison_results` | 1 |
| `identity_match_candidates` | 1 |
| `identity_review_decisions` | 1 |

The fixture is entirely fictional: one organization, two staff actors, two
student-style records, Khmer/Latin name forms, one comparison result, one
review candidate and one rejected decision.

### 5.1 Full W4-03 acceptance check

Run the disposable-database acceptance check:

```bash
cd backend
npm run db:acceptance
```

It recreates `khmer_name_matching_acceptance`, applies `M001`–`M003`, loads the
fictional fixture, and runs `scripts/verify-database.sql`. The SQL script
asserts the 8 tables, 15 foreign keys, 39 `CHECK` constraints, 6 unique
constraints, 30 indexes and 3 `updated_at` triggers, then runs 29 negative
insert/update cases that must be rejected with a specific SQLSTATE. It also
checks the record → candidate → decision cascade rules and the reviewer
`RESTRICT` rule. Its test rows are rolled back. Finally, it boots the NestJS
module context and queries the migrated schema through `PG_POOL`.

Captured output and the criterion-by-criterion result are in
[`w4-03-acceptance-evidence.md`](./w4-03-acceptance-evidence.md). Audit logging
is a W6 item per T365; this check covers the review-decision audit fields and
the append-only design shape, not a separate audit-log feature.

## 6. Dump and restore

Manual round trip (uses the `PG*` variables and database name):

```bash
# Dump the source database (custom format is compact and restorable).
pg_dump --format=custom --file=/secure/local/path/identity-backup.dump "$PGDATABASE"

# Restore into a fresh database.
createdb khmer_name_matching_restore
pg_restore --exit-on-error --dbname=khmer_name_matching_restore \
  /secure/local/path/identity-backup.dump

# Compare with the counts from section 5.
psql -d khmer_name_matching_restore -v ON_ERROR_STOP=1 \
  -P pager=off -f scripts/identity-counts.sql
```

If you configured only `DATABASE_URL`, replace the database arguments with that
URI (`pg_dump ... "$DATABASE_URL"`, `psql "$DATABASE_URL" ...`).

Repeatable check (recreates `khmer_name_matching_backup_src` and
`khmer_name_matching_backup_restore`, then fails if counts differ):

```bash
cd backend
npm run db:backup-restore:test
```

The script loads `backend/.env` (exported variables win), expects the server and
client tools on `PATH`, and deliberately clears `DATABASE_URL` so the throw-away
database names win over a configured URI. See
[`backup-restore-evidence.md`](./backup-restore-evidence.md) for a captured
successful run.

## 7. Start NestJS

```bash
cd backend
npm run start:dev
```

`ConfigModule` loads `.env`; `DatabaseModule` exposes a lazy `pg` pool as
`PG_POOL` for future identity feature modules. Building the app does not open a
database connection, so the API can start before the database is ready.
Run `npm run db:migrate` before any feature code queries the identity tables.

## 8. Troubleshooting

| Symptom | Check |
|---|---|
| `ECONNREFUSED` / `connection refused` | PostgreSQL is running and `PGHOST`/`PGPORT` match the cluster. |
| `database ... does not exist` | Run `createdb` as described above, or fix `PGDATABASE`/`DATABASE_URL`. |
| `role ... does not exist` | Create the role (`createuser`) or set `PGUSER`/`DATABASE_URL`. |
| `password authentication failed for user "..."` | Set/reset the role password (`sudo -u postgres psql -c "\password zeno"`) and put the same value in `PGPASSWORD` in `backend/.env`. |
| `permission denied to create extension "pgcrypto"` | Use a role allowed to install extensions, or ask the database administrator. PostgreSQL 15+ provides `gen_random_uuid()` without the extension, but `M001` still declares it. |
| `checksum mismatch` | An applied migration was edited. Revert it and add a new `M###` migration instead. |
| `psql` cannot see `DATABASE_URL` | `psql` only reads `PG*`; pass the URI explicitly (`psql "$DATABASE_URL" ...`) or use the helper scripts. |

Backups of real identity data are restricted. Store them encrypted, restrict
access and delete them according to the retention decision in PR-07; the local
prototype must contain fictional records only.
