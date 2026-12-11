#!/usr/bin/env bash
#
# Repeatable T293/T305 backup and restore check using fictional records only.
#
# Requirements:
#   - PostgreSQL 15+ server and client tools (psql, pg_dump, pg_restore,
#     createdb, dropdb) on PATH.
#   - A role that may create/drop the two throw-away databases.
#   - PG* connection variables (or defaults) documented in
#     docs/database/postgresql-setup.md.
#
# The script:
#   1. creates a fresh source database and applies migrations;
#   2. loads test/fixtures/fictional-identity-records.sql;
#   3. dumps the source database;
#   4. restores the dump into a second fresh database;
#   5. compares row counts between source and restore.

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
TMP_ROOT="${TMPDIR:-/tmp}"
SOURCE_DB="${SOURCE_DB:-khmer_name_matching_backup_src}"
RESTORE_DB="${RESTORE_DB:-khmer_name_matching_backup_restore}"

DUMP_FILE="$(mktemp "$TMP_ROOT/khmer-identity-XXXXXX.dump")"
SOURCE_COUNTS="$(mktemp "$TMP_ROOT/khmer-identity-source-counts-XXXXXX")"
RESTORE_COUNTS="$(mktemp "$TMP_ROOT/khmer-identity-restore-counts-XXXXXX")"

cleanup() {
  rm -f "$DUMP_FILE" "$SOURCE_COUNTS" "$RESTORE_COUNTS"
}
trap cleanup EXIT

cd "$BACKEND_DIR"

# The migration runner deliberately prefers DATABASE_URL over PGDATABASE.
# Clear it for this check so the throw-away database names below win, even if
# a developer's .env defines DATABASE_URL.
export DATABASE_URL=

echo "== 1. Build and migrate a fresh source database: $SOURCE_DB"
dropdb --if-exists "$SOURCE_DB"
createdb "$SOURCE_DB"
export PGDATABASE="$SOURCE_DB"
npm run db:migrate

echo "== 2. Load fictional fixture data"
psql -v ON_ERROR_STOP=1 -P pager=off -f test/fixtures/fictional-identity-records.sql

echo "== 3. Dump source database to a custom-format archive"
pg_dump --format=custom --file="$DUMP_FILE" "$SOURCE_DB"
echo "dump size: $(wc -c < "$DUMP_FILE") bytes"

echo "== 4. Restore into a fresh database: $RESTORE_DB"
dropdb --if-exists "$RESTORE_DB"
createdb "$RESTORE_DB"
pg_restore --exit-on-error --no-owner --no-acl --dbname="$RESTORE_DB" "$DUMP_FILE"

echo "== 5. Verify row counts"
psql -v ON_ERROR_STOP=1 -P pager=off -d "$SOURCE_DB" -f "$SCRIPT_DIR/identity-counts.sql" | tee "$SOURCE_COUNTS"
echo "-- restored database --"
psql -v ON_ERROR_STOP=1 -P pager=off -d "$RESTORE_DB" -f "$SCRIPT_DIR/identity-counts.sql" | tee "$RESTORE_COUNTS"

diff -u "$SOURCE_COUNTS" "$RESTORE_COUNTS"
echo "PASS: source and restored row counts match."
