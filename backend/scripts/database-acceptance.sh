#!/usr/bin/env bash
#
# W4-03 database acceptance check (T293/T305).
#
# Creates a disposable database, applies the versioned migrations, loads the
# fictional fixture, and runs the structural/constraint assertions in
# scripts/verify-database.sql. The database is left in place for inspection and
# is recreated on the next run.
#
# Requirements:
#   - PostgreSQL 15+ server and client tools (psql, createdb, dropdb).
#   - A role that may create and drop databases.
#   - backend/.env (or exported PG* variables) with normal TCP credentials.
#
# Usage:
#   npm run db:acceptance
#   # or, with the PG* variables exported:
#   bash scripts/database-acceptance.sh

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
ACCEPTANCE_DB="${ACCEPTANCE_DB:-khmer_name_matching_acceptance}"

cd "$BACKEND_DIR"

# Allow a direct `bash scripts/database-acceptance.sh` run to use the same
# local settings as the Nest app. Exported variables still win.
if [[ -f .env ]]; then
  set -a
  # shellcheck disable=SC1091
  . ./.env
  set +a
fi

# The runner prefers DATABASE_URL. Clear it so the disposable database name
# below wins even when .env configures a full connection URI.
export DATABASE_URL=

echo "== 1. Recreate disposable database: $ACCEPTANCE_DB"
export PGDATABASE=postgres
dropdb --if-exists "$ACCEPTANCE_DB"
createdb "$ACCEPTANCE_DB"

echo "== 2. Apply versioned migrations"
export PGDATABASE="$ACCEPTANCE_DB"
npm run db:migrate

echo "== 3. Load fictional seed data"
npm run db:seed:demo

echo "== 4. Verify tables, relationships, constraints, indexes and seed counts"
psql -v ON_ERROR_STOP=1 -P pager=off -f scripts/verify-database.sql

echo "== 5. Verify the NestJS PG_POOL provider against the migrated schema"
node scripts/with-env.mjs node scripts/verify-pool.mjs

echo "PASS: W4-03 database acceptance checks completed on $ACCEPTANCE_DB."
