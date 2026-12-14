# K-ID — Khmer Intelligent Identity Resolution

Academic MVP for Khmer/Latin name matching, duplicate review and identity
records. The application is composed of React, NestJS, PostgreSQL and an
internal Python FastAPI service.

> Similarity scores are review signals, not proof of identity. Use fictional or
> authorized data only; the current stack has no authentication and must not be
> exposed publicly.

## Quick start with Docker

```bash
cp .env.example .env
# Set POSTGRES_PASSWORD in .env (local only, never commit it)
docker compose up --build
```

Open <http://localhost:8080>.

| Service | URL |
|---|---|
| React application | <http://localhost:8080> |
| NestJS health | <http://localhost:3000/api/health> |
| Dependency health | <http://localhost:3000/api/v1/system/health> |
| Swagger UI | <http://localhost:3000/api> |

The one-shot `migrate` service applies `M001`–`M003` and loads the fictional
fixture. Database data persists in the `khmer-name-matching_pgdata` volume;
`docker compose down` keeps it and `docker compose down -v` deletes it.

Run the full acceptance check with:

```bash
bash scripts/docker-acceptance.sh
```

## Architecture

```text
React (web:8080)
  └─ /api ──► NestJS (backend:3000)
                ├─ PostgreSQL (db:5432)
                └─ FastAPI (nlp:8000)
```

See [ADR-001](docs/architecture/ADR-001-main-api-architecture.md).

## Documentation

- [Docker Compose environment](docs/development/docker-compose.md)
- [PostgreSQL setup and migrations](docs/database/postgresql-setup.md)
- [Identity records schema](docs/database/identity-records-schema.md)
- [W4-03 database acceptance evidence](docs/database/w4-03-acceptance-evidence.md)
- [W4-07 name matching API evidence](docs/reviews/W4-07-NAME-MATCHING-API-EVIDENCE.md)
- [API contract](docs/api/API-CONTRACT-v1.md)

## Local development without Docker

```bash
# PostgreSQL migrations + fictional seed
cd backend
cp .env.example .env
npm install
npm run db:migrate
npm run db:seed:demo

# FastAPI
cd ../matching-algorithm
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python -m uvicorn api_server:app --host 127.0.0.1 --port 8000

# NestJS (new terminal)
cd backend
NLP_BASE_URL=http://127.0.0.1:8000 npm run start:dev

# React (new terminal)
cd web
npm install
npm run dev
```

## Data and security

- All seeded records are fictional (`backend/test/fixtures/fictional-identity-records.sql`).
- `.env` is git-ignored; no credentials belong in source control.
- FastAPI and PostgreSQL are internal services in the Compose network.
- Authentication, RBAC, audit logging and production hardening remain later
  tasks. Do not load real identity data into this development stack.
