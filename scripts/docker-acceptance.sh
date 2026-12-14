#!/usr/bin/env bash
#
# W4-02 end-to-end acceptance check for the Docker Compose environment.
#
# Proves:
#   1. `docker compose up --build` starts db, nlp, migrate, backend and web;
#   2. the React build is served by nginx;
#   3. requests through the web origin reach NestJS;
#   4. NestJS reaches PostgreSQL and FastAPI;
#   5. name comparison works through React -> NestJS -> FastAPI;
#   6. a written row survives a database restart and a full compose down/up.
#
# The stack is left running for manual inspection. The temporary persistence row
# is removed at the end, so the seeded counts return to normal.

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

# Docker Desktop on Linux exposes its own socket; the default /var/run socket
# can belong to root even when Desktop is running.
if ! docker info >/dev/null 2>&1 && [[ -S "${HOME}/.docker/desktop/docker.sock" ]]; then
  export DOCKER_HOST="unix://${HOME}/.docker/desktop/docker.sock"
fi

COMPOSE="${COMPOSE:-docker compose}"
MARKER_REF="W4-02-PERSIST"
MARKER_ORG="11111111-1111-4111-8111-111111111111"

if [[ ! -f .env ]]; then
  echo "ERROR: .env is missing. Run: cp .env.example .env and set POSTGRES_PASSWORD." >&2
  exit 1
fi

set -a
# shellcheck disable=SC1091
. ./.env
set +a

WEB_PORT="${WEB_PORT:-8080}"
BACKEND_PORT="${BACKEND_PORT:-3000}"
WEB_URL="http://localhost:${WEB_PORT}"
BACKEND_URL="http://localhost:${BACKEND_PORT}"

psql_db() {
  $COMPOSE exec -T -e PGPASSWORD="${POSTGRES_PASSWORD}" db \
    psql -U "${POSTGRES_USER:-khmer}" -d "${POSTGRES_DB:-khmer_name_matching}" \
    -v ON_ERROR_STOP=1 -P pager=off "$@"
}

cleanup_marker() {
  psql_db -c \
    "DELETE FROM identity_records WHERE organization_id = '${MARKER_ORG}' AND external_ref = '${MARKER_REF}';" \
    >/dev/null 2>&1 || true
}

NLP_STOPPED=0
cleanup() {
  cleanup_marker
  if [[ "${NLP_STOPPED}" == "1" ]]; then
    $COMPOSE start nlp >/dev/null 2>&1 || true
  fi
}
trap cleanup EXIT

wait_for_url() {
  local url="$1" label="$2"

  for _ in $(seq 1 90); do
    if curl -fsS --max-time 3 "$url" >/dev/null 2>&1; then
      echo "ready: ${label}"
      return 0
    fi
    sleep 2
  done

  echo "ERROR: timed out waiting for ${label} (${url})" >&2
  $COMPOSE ps >&2 || true
  $COMPOSE logs --tail=120 >&2 || true
  return 1
}

assert_json() {
  local body="$1" expression="$2" label="$3"

  printf '%s' "$body" | node -e '
    const chunks = [];
    process.stdin.on("data", (chunk) => chunks.push(chunk)).on("end", () => {
      const data = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      const check = Function("data", `return (${process.argv[1]});`);
      if (!check(data)) {
        console.error(`FAIL: ${process.argv[2]} -> ${JSON.stringify(data)}`);
        process.exit(1);
      }
      console.log(`PASS: ${process.argv[2]}`);
    });
  ' "$expression" "$label"
}

echo "== 1. Build and start the Compose stack"
$COMPOSE up --build -d

echo "== 2. Wait for service health"
wait_for_url "${WEB_URL}/healthz" "web (nginx)"
wait_for_url "${BACKEND_URL}/api/health" "backend (NestJS)"

echo "== 3. Verify the React build is served"
page_html="$(curl -fsS "${WEB_URL}/")"
printf '%s' "${page_html}" | grep -q 'id="root"' || {
  echo "FAIL: React root element not served" >&2
  exit 1
}
echo "PASS: React application served by nginx"

asset_path="$(printf '%s' "${page_html}" | grep -oE '/assets/[^"]+\.js' | head -1 || true)"
if [[ -n "${asset_path}" ]]; then
  asset_content="$(curl -fsS "${WEB_URL}${asset_path}")"
  printf '%s' "${asset_content}" | grep -q '/api/v1/names/compare' || {
    echo "FAIL: built frontend does not target the NestJS comparison route" >&2
    exit 1
  }
  echo "PASS: built frontend targets NestJS /api/v1/names/compare"
fi

echo "== 4. Verify React origin -> NestJS -> PostgreSQL + FastAPI"
assert_json "$(curl -fsS "${WEB_URL}/api/health")" \
  "data.status === 'ok'" \
  "web origin proxies /api to NestJS"

assert_json "$(curl -fsS "${WEB_URL}/api/v1/system/health")" \
  "data.status === 'ok' && data.dependencies.postgres === 'ok' && data.dependencies.nlp === 'ok'" \
  "NestJS reaches PostgreSQL and FastAPI"

assert_json "$(curl -fsS "${WEB_URL}/api/v1/identities")" \
  "data.success === true && data.meta.total === 2" \
  "seeded identity records are served from PostgreSQL"

echo "== 5. Verify name comparison end-to-end"
COMPARE_BODY='{"firstName":"សុខ ដារ៉ា","secondName":"Sokh Dara"}'
assert_json "$(curl -fsS -X POST -H 'Content-Type: application/json' -d "${COMPARE_BODY}" "${WEB_URL}/api/v1/names/compare")" \
  "data.success === true && data.data.score !== null && data.data.score >= 0 && data.data.score <= 100 && data.data.confidenceLevel === null && data.data.comparisonType === 'khmer_latin' && typeof data.data.explanation === 'string' && data.data.explanation.length > 0 && data.data.details && typeof data.data.details === 'object'" \
  "React -> NestJS -> FastAPI comparison returns the approved response shape"

invalid_body="$(curl -sS -X POST -H 'Content-Type: application/json' -d '{"firstName":"","secondName":"B"}' "${WEB_URL}/api/v1/names/compare")"
status="$(curl -s -o /dev/null -w '%{http_code}' -X POST -H 'Content-Type: application/json' -d '{"firstName":"","secondName":"B"}' "${WEB_URL}/api/v1/names/compare")"
if [[ "${status}" != "400" ]]; then
  echo "FAIL: empty name should return 400, got ${status}" >&2
  exit 1
fi
assert_json "${invalid_body}" \
  "data.success === false && data.error.code === 'VALIDATION_ERROR' && Array.isArray(data.error.details) && data.error.details.length > 0" \
  "invalid input is rejected with the contract error envelope"

unknown_body="$(curl -sS -X POST -H 'Content-Type: application/json' -d '{"firstName":"A","secondName":"B","role":"admin"}' "${WEB_URL}/api/v1/names/compare")"
assert_json "${unknown_body}" \
  "data.success === false && data.error.code === 'VALIDATION_ERROR' && data.error.details.some((item) => item.field === 'role')" \
  "unknown fields are rejected with field details"

echo "== 5b. Verify NLP outage is mapped to a contract error"
$COMPOSE stop nlp >/dev/null
NLP_STOPPED=1
outage_file="$(mktemp "${TMPDIR:-/tmp}/w4-07-outage.XXXXXX")"
outage_status="$(curl -s -o "${outage_file}" -w '%{http_code}' -X POST -H 'Content-Type: application/json' -d "${COMPARE_BODY}" "${WEB_URL}/api/v1/names/compare")"
if [[ ! "${outage_status}" =~ ^(502|503|504)$ ]]; then
  echo "FAIL: NLP outage should return 502/503/504, got ${outage_status}" >&2
  cat "${outage_file}" >&2 || true
  rm -f "${outage_file}"
  exit 1
fi
assert_json "$(cat "${outage_file}")" \
  "data.success === false && ['NLP_BAD_RESPONSE', 'NLP_UNAVAILABLE', 'NLP_TIMEOUT'].includes(data.error.code)" \
  "NLP outage returns a stable error code (HTTP ${outage_status})"
rm -f "${outage_file}"
$COMPOSE start nlp >/dev/null
NLP_STOPPED=0
for _ in $(seq 1 45); do
  body="$(curl -fsS "${WEB_URL}/api/v1/system/health" 2>/dev/null || true)"
  if printf '%s' "${body}" | grep -q '"nlp":"ok"'; then break; fi
  sleep 2
done
assert_json "$(curl -fsS "${WEB_URL}/api/v1/system/health")" \
  "data.status === 'ok' && data.dependencies.nlp === 'ok'" \
  "NLP recovers after the outage check"

echo "== 6. Verify PostgreSQL persistence"
psql_db -c \
  "INSERT INTO identity_records (organization_id, external_ref, status) VALUES ('${MARKER_ORG}', '${MARKER_REF}', 'active') ON CONFLICT DO NOTHING;" \
  >/dev/null

assert_json "$(curl -fsS "${BACKEND_URL}/api/v1/identities")" \
  "data.meta.total === 3" \
  "persistence marker inserted"

echo "== 6a. Restart the database container"
$COMPOSE restart db >/dev/null
wait_for_url "${BACKEND_URL}/api/health" "backend after database restart"
for _ in $(seq 1 30); do
  body="$(curl -fsS "${BACKEND_URL}/api/v1/system/health" 2>/dev/null || true)"
  if printf '%s' "${body}" | grep -q '"postgres":"ok"'; then break; fi
  sleep 2
done
assert_json "$(curl -fsS "${BACKEND_URL}/api/v1/identities")" \
  "data.meta.total === 3" \
  "row survives a database container restart"

echo "== 6b. Recreate the containers with the same volume"
$COMPOSE down >/dev/null
$COMPOSE up -d
wait_for_url "${WEB_URL}/healthz" "web after compose down/up"
wait_for_url "${BACKEND_URL}/api/health" "backend after compose down/up"
assert_json "$(curl -fsS "${BACKEND_URL}/api/v1/identities")" \
  "data.meta.total === 3" \
  "row survives a full compose down/up"

cleanup_marker
assert_json "$(curl -fsS "${BACKEND_URL}/api/v1/identities")" \
  "data.meta.total === 2" \
  "temporary persistence row removed"

echo
echo "PASS: W4-02 Docker acceptance checks completed."
echo "Web:      ${WEB_URL}"
echo "API:      ${BACKEND_URL}/api"
echo "Swagger:  ${BACKEND_URL}/api"
