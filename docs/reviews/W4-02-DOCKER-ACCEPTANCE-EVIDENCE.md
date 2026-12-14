# W4-02 — Docker Compose acceptance evidence

**Task:** W4-02 Complete Full-Stack Integration and Docker Environment  
**Owner:** SOTH PICHPANHA  
**Date:** 2026-12-14  
**Data:** fictional fixture only
([`backend/test/fixtures/fictional-identity-records.sql`](../../backend/test/fixtures/fictional-identity-records.sql)).

## 1. Environment

| Item | Value |
|---|---|
| Host | Linux, Docker Desktop |
| Docker Engine | 29.10.2 |
| Compose | Docker Compose v2 plugin |
| Node.js used by tests | v24.22.3 |
| Web | `khmer-name-matching-web:local` (nginx + Vite build) |
| Backend | `khmer-name-matching-backend:local` (NestJS) |
| NLP | `khmer-name-matching-nlp:local` (FastAPI) |
| Database | `postgres:16-alpine` with named volume `pgdata` |

Docker Desktop on this Linux host exposes its socket at
`unix://${HOME}/.docker/desktop/docker.sock`. `scripts/docker-acceptance.sh`
detects that socket when the default `/var/run/docker.sock` is not accessible.

## 2. Reproduce

From the repository root:

```bash
cp .env.example .env
# set a local-only POSTGRES_PASSWORD in .env

docker compose up --build
bash scripts/docker-acceptance.sh
```

The script leaves the stack running and removes only its temporary persistence
row. No real identity data is used.

## 3. Result

`bash scripts/docker-acceptance.sh` exited `0`. The final run printed:

```text
== 1. Build and start the Compose stack
== 2. Wait for service health
ready: web (nginx)
ready: backend (NestJS)
== 3. Verify the React build is served
PASS: React application served by nginx
PASS: built frontend targets NestJS /api/v1/names/compare
== 4. Verify React origin -> NestJS -> PostgreSQL + FastAPI
PASS: web origin proxies /api to NestJS
PASS: NestJS reaches PostgreSQL and FastAPI
PASS: seeded identity records are served from PostgreSQL
== 5. Verify name comparison end-to-end
PASS: React -> NestJS -> FastAPI comparison returns the approved response shape
PASS: invalid input is rejected with the contract error envelope
PASS: unknown fields are rejected with field details
== 5b. Verify NLP outage is mapped to a contract error
PASS: NLP outage returns a stable error code (HTTP 503)
PASS: NLP recovers after the outage check
== 6. Verify PostgreSQL persistence
PASS: persistence marker inserted
== 6a. Restart the database container
ready: backend after database restart
PASS: row survives a database container restart
== 6b. Recreate the containers with the same volume
ready: web after compose down/up
ready: backend after compose down/up
PASS: row survives a full compose down/up
PASS: temporary persistence row removed

PASS: W4-02 Docker acceptance checks completed.
```

## 4. Acceptance criteria mapping

| Criterion | Evidence |
|---|---|
| `docker compose up --build` starts the application | Step 1; all five services started |
| All required services start successfully | `db`, `nlp`, one-shot `migrate`, `backend`, `web` healthy |
| Frontend requests reach NestJS | Step 3–4: nginx `/api` proxy and built asset target |
| NestJS communicates with PostgreSQL | Step 4: `/api/v1/system/health` and `/api/v1/identities` |
| NestJS communicates with FastAPI | Step 4–5: dependency health and real comparison |
| Name comparison works end-to-end | Step 5: Khmer/Latin comparison through nginx → NestJS → FastAPI |
| Database records persist after restart | Step 6a: database container restart |
| Records persist after full down/up | Step 6b: `docker compose down` then `up -d` with the same volume |
| No credentials or secrets committed | Root `.env` is git-ignored; only `.env.example` placeholders are tracked |
| Team can reproduce from documentation | `README.md`, `docs/development/docker-compose.md` |

## 5. Service and health evidence

| Check | Result |
|---|---|
| `db` health | `pg_isready` |
| `nlp` health | `GET /api/health` |
| `migrate` | `M001`–`M003` applied, fictional fixture loaded, exits 0 |
| `backend` health | `GET /api/health` |
| `web` health | `GET /healthz` |
| Dependency health | `{ "status": "ok", "dependencies": { "postgres": "ok", "nlp": "ok" } }` |
| Seeded records | `GET /api/v1/identities` returns the fictional records |
| Invalid comparison | HTTP 400 `VALIDATION_ERROR` with field details |
| NLP stopped | HTTP 503 `NLP_UNAVAILABLE` (stable contract code) |

## 6. Security and data notes

- `.env` remains untracked; the Compose file requires `POSTGRES_PASSWORD` and
  contains no default password.
- PostgreSQL and FastAPI are not part of the browser-facing origin in the
  application flow.
- The fixture is fictional (demo school/users/students).
- There is still no authentication/RBAC. Do not expose this stack publicly or
  load real identity data.

## 7. Known repository limitation

This repository intentionally untracks `package.json` and `package-lock.json`.
The Docker build works when those manifests exist in the working tree, which is
the case in the development workspace. A clean clone without the manifests
cannot run `npm ci` inside the images; that remains a reproducibility caveat
documented in `docs/development/docker-compose.md`.
