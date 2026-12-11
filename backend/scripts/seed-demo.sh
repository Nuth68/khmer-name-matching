#!/usr/bin/env bash
#
# Load the fictional T293 verification records into the configured database.
# Requires `psql` on PATH. Honours DATABASE_URL first, then the PG* variables.

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
FIXTURE="$SCRIPT_DIR/../test/fixtures/fictional-identity-records.sql"

if [[ -n "${DATABASE_URL:-}" ]]; then
  exec psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -P pager=off -f "$FIXTURE"
fi

exec psql -v ON_ERROR_STOP=1 -P pager=off -f "$FIXTURE"
