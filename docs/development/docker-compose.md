# Docker Compose development environment

**Task:** W4-02 Complete Full-Stack Integration and Docker Environment  
**Owner:** SOTH PICHPANHA (support: PRAVE VINUTH, YI MONIROM, THOU LAIHENG)  
**Status:** Implemented and locally verified on 2026-12-11

The Compose stack runs the whole application with one command:

```text
browser
  └─ web (React build + nginx)            :8080
       └─ /api → backend (NestJS)         :3000
            ├─ db (PostgreSQL)            internal :5432
            └─ nlp (FastAPI)              internal :8000
```

The browser only talks to nginx on a single origin. nginx proxies `/api` to
NestJS, NestJS owns PostgreSQL access, and NestJS calls FastAPI internally. This
matches [ADR-001](../architecture/ADR-001-main-api-architecture.md).

## 1. Prerequisites

- Docker Desktop with Compose v2 (`docker compose version`).
- On Linux, the Docker daemon must be running and your user must be able to use
  it. On Windows/macOS, start Docker Desktop.
- About 4 GB of free disk space for the images (the Python NLP image is the
  largest).
- No local Node.js, Python or PostgreSQL installation is required for the
  Compose path.

## 2. First start

From the repository root:

```bash
cp .env.example .env
# Edit .env and replace POSTGRES_PASSWORD with a local-only password.
# .env is git-ignored; never commit it.

docker compose up --build
```

Expected startup order:

1. `db` becomes healthy (`pg_isready`).
2. `nlp` becomes healthy (`/api/health`).
3. `migrate` applies `M001`–`M003` and loads the fictional fixture, then exits
   successfully.
4. `backend` starts only after the migration task succeeds and becomes healthy.
5. `web` starts after NestJS is healthy.

Open:

| URL | Purpose |
|---|---|
| <http://localhost:8080> | React application through nginx |
| <http://localhost:8080/api/health> | NestJS health through the web origin |
| <http://localhost:3000/api/health> | NestJS health directly |
| <http://localhost:3000/api/v1/system/health> | PostgreSQL + FastAPI dependency health |
| <http://localhost:3000/api> | Swagger UI |

Stop the stack:

```bash
docker compose down       # keeps the database volume
docker compose down -v    # also deletes the database volume (destructive)
```

## 3. Services

| Service | Build | Host port | Internal address | Purpose |
|---|---|---|---|---|
| `web` | `web/Dockerfile` | `8080` | `web:80` | Vite build served by nginx; proxies `/api` |
| `backend` | `backend/Dockerfile` | `3000` | `backend:3000` | NestJS public API, PostgreSQL owner, FastAPI client |
| `nlp` | `matching-algorithm/Dockerfile` | none | `nlp:8000` | Internal FastAPI name-similarity service |
| `db` | `postgres:16-alpine` | `5433` | `db:5432` | PostgreSQL with persistent volume |
| `migrate` | `backend/Dockerfile` | none | — | One-shot migrations + fictional seed |

`nlp` and `db` are not published to the host by the application configuration
except for the optional PostgreSQL inspection port. The application flow uses
the internal bridge network only.

## 4. Environment variables

Compose reads `.env` from the repository root. Copy
[`.env.example`](../../.env.example) and keep `.env` local.

| Variable | Default | Used by |
|---|---|---|
| `POSTGRES_USER` | `khmer` | `db`, `backend`, `migrate` |
| `POSTGRES_PASSWORD` | *required* | `db`, `backend`, `migrate` |
| `POSTGRES_DB` | `khmer_name_matching` | `db`, `backend`, `migrate` |
| `POSTGRES_PORT` | `5433` | host mapping for `db` |
| `BACKEND_PORT` | `3000` | host mapping for NestJS |
| `WEB_PORT` | `8080` | host mapping for nginx |
| `NLP_TIMEOUT_MS` | `10000` | NestJS → FastAPI timeout |

`POSTGRES_PASSWORD` is intentionally required: Compose fails fast instead of
shipping a default password. `.env` is git-ignored and `.env.example` contains
only a placeholder.

## 5. Database migrations and seed data

The `migrate` service runs:

```bash
node dist/database/migrate.js
bash scripts/seed-demo.sh
```

- Migrations are the versioned `backend/migrations/M001`–`M003` files recorded
  in `schema_migrations` with SHA-256 checksums.
- Re-running is safe: applied migrations are skipped and the fictional fixture
  uses `ON CONFLICT (id) DO NOTHING`.
- The fixture is entirely fictional (demo school, demo users, student-style
  records). No real identity data is used.
- Add a new migration as `backend/migrations/M004_*.sql`; the next
  `docker compose up` applies it.

The database data lives in the named volume `khmer-name-matching_pgdata`.
Restarting or recreating containers keeps it. Only `docker compose down -v`
removes it.

## 6. Health checks and dependency order

| Service | Check |
|---|---|
| `db` | `pg_isready` for the configured user/database |
| `nlp` | `GET /api/health` |
| `backend` | `GET /api/health` |
| `web` | `GET /healthz` |

`backend` waits for `db` healthy, `nlp` healthy and `migrate` completed
successfully. `web` waits for `backend` healthy. If a check fails, Compose shows
the service as unhealthy and `docker compose ps`/`logs` show why.

`GET /api/v1/system/health` returns:

```json
{
  "status": "ok",
  "dependencies": { "postgres": "ok", "nlp": "ok" }
}
```

It returns `degraded` (HTTP 200) when only FastAPI is down, and `unhealthy`
(HTTP 503) when PostgreSQL is down.

## 7. End-to-end verification

```bash
# Through nginx → NestJS
curl -s http://localhost:8080/api/health

# NestJS → PostgreSQL + FastAPI
curl -s http://localhost:8080/api/v1/system/health

# Seeded records (fictional)
curl -s http://localhost:8080/api/v1/identities

# React → NestJS → FastAPI name comparison
curl -s -X POST http://localhost:8080/api/v1/names/compare \
  -H 'Content-Type: application/json' \
  -d '{"firstName":"សុខ ដារ៉ា","secondName":"Sokh Dara"}'
```

Or run the repeatable acceptance check:

```bash
bash scripts/docker-acceptance.sh
```

It builds and starts the stack, checks the React build, proxies through nginx,
queries PostgreSQL and FastAPI through NestJS, compares names, verifies the
success and validation envelopes, stops NLP to prove a stable 502/503/504 error
code, restarts NLP, writes a marker row, restarts the database, recreates the
containers, and confirms the row survives. It removes the marker at the end and
leaves the stack running.

Captured results are in
[`W4-02-DOCKER-ACCEPTANCE-EVIDENCE.md`](../reviews/W4-02-DOCKER-ACCEPTANCE-EVIDENCE.md)
and [`W4-07-NAME-MATCHING-API-EVIDENCE.md`](../reviews/W4-07-NAME-MATCHING-API-EVIDENCE.md).

## 8. Local development without Docker

Run each service in its own terminal:

```bash
# 1. PostgreSQL + migrations + seed (see ../database/postgresql-setup.md)
cd backend
cp .env.example .env
npm run db:migrate
npm run db:seed:demo

# 2. FastAPI
cd matching-algorithm
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python -m uvicorn api_server:app --host 127.0.0.1 --port 8000

# 3. NestJS
cd backend
NLP_BASE_URL=http://127.0.0.1:8000 npm run start:dev

# 4. React
cd web
npm install
npm run dev
```

Vite proxies `/api` to NestJS on port 3000 (`VITE_API_PROXY_TARGET` can override
it). React never calls FastAPI directly.

## 9. Troubleshooting

| Symptom | Check |
|---|---|
| `POSTGRES_PASSWORD` error | `.env` is missing or the password is blank |
| Port already in use | Change `WEB_PORT`, `BACKEND_PORT` or `POSTGRES_PORT` in `.env` |
| `backend` unhealthy | `docker compose logs backend`; check `/api/v1/system/health` |
| `nlp` unhealthy | `docker compose logs nlp`; the model import can take up to a minute on first boot |
| Seed failed with duplicate key | The fixture is idempotent; check that the current image has the updated fixture |
| Stale schema or data | `docker compose down -v` then `docker compose up --build` (destructive) |
| Port 5433 unused but `db` won't start | Check `docker compose ps`; another container may hold the name |

Useful commands:

```bash
docker compose ps
docker compose logs -f backend
docker compose build --no-cache backend
docker compose exec db psql -U khmer -d khmer_name_matching
```

## 10. Security notes

- `.env` is git-ignored; only `.env.example` placeholders are committed.
- PostgreSQL and FastAPI are not part of the browser-facing origin.
- The Compose password is for local development only. Production needs a secret
  manager, TLS, restricted network policy and least-privilege roles.
- The application still has no authentication/RBAC; do not expose this stack to
  an untrusted network or load real identity data.
- Rate limiting, audit logging and production retention remain later tasks.

## 11. Repository manifest note

This repository intentionally untracks `package.json` and `package-lock.json`.
The Dockerfiles work when those files are present in the working tree (as they
are in the development workspace). A fresh clone that does not include the
manifests cannot run `npm ci`/`npm run build` inside the images. If W4-02 must be
reproducible from a clean clone, the manifests need to be tracked again or
provided by a separate approved artifact.
