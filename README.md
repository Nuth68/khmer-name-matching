# K-ID — Khmer Intelligent Identity Resolution

Academic MVP for Khmer/Latin name matching, duplicate review and identity
records. The application is composed of React, NestJS, PostgreSQL and an
internal Python FastAPI service.

> Similarity scores are review signals. Use **fictional demo records only**,
> including names, dates of birth, documents and imports. The repo has basic
> staff sign-in, but authentication coverage and production hardening are
> incomplete. Treat this as a demo.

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

The one-shot `migrate` service applies the versioned SQL migrations and loads the fictional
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

## Heroku demo deployment

Use three **Cedar apps with the Container stack**. Each runs one `web` process
from its service directory. Attach Heroku Postgres as the API app's primary
database. The React build is served by nginx, which forwards browser requests
from `/api` to the API app over HTTPS. This preserves same-origin session
cookies and lets you change the API URL without rebuilding the website.
The API calls FastAPI over HTTPS. The matcher app has a publicly routable URL
on this layout. Use fictional demo records only and share the demo URL only
with your intended testers.

| App | Docker build context | Runtime |
|---|---|---|
| Website | `./web` | Vite build served by nginx on `$PORT` |
| API | `./backend` | Nest build started with `node dist/main.js` on `$PORT` |
| Matcher | `./matching-algorithm` | FastAPI served by Uvicorn on `$PORT`, including the repo's model and resources |

### 1. Set up the apps and config vars

Do these steps manually in Heroku. Install Docker and the Heroku CLI, sign in,
create three Cedar apps, and set each stack to `container`. Attach Heroku
Postgres to the API and make it the primary database. Wait for it to become
available. The attachment manages `DATABASE_URL`, including credential
rotation.

| App | Config var | Value |
|---|---|---|
| Website | `API_UPSTREAM_URL` | API app's HTTPS origin from Heroku Settings, with no `/api` suffix |
| API | `DATABASE_URL` | Provided by the primary Postgres attachment |
| API | `PGSSLMODE` | `require` for TLS using the project's existing PostgreSQL config |
| API | `NLP_BASE_URL` | Matcher's HTTPS origin from Heroku Settings, with no `/api` suffix |
| API | `JWT_SECRET` | Unique random secret, for example generated with `openssl rand -hex 32` |
| API | `NLP_TIMEOUT_MS` | Optional, defaults to `10000` |
| API | `CLOUDINARY_URL` | Optional Cloudinary add-on credential for private Live Scan photos; set only on the API app. See [Cloudinary setup](docs/storage/cloudinary-setup.md). |
| Matcher | — | Heroku provides the runtime port |

Heroku sets `PORT` for all three web processes. The API image sets
`NODE_ENV=production` for secure cookies. Put the JWT secret in the API app's
config vars before release. Keep credentials out of Git, Docker build
arguments, and the React build.

### 2. Build and release the matcher, then the API

Run these commands from the repository root after creating the apps. Replace
the placeholder names with your actual app names. These flags build single
x86-64 Docker Schema 2 images, including on Apple Silicon, for the Heroku registry.

```sh
MATCHER_APP=your-matcher-app
API_APP=your-api-app
WEB_APP=your-website-app

heroku container:login

docker buildx build --platform linux/amd64 --provenance=false --sbom=false \
  --output type=docker,oci-mediatypes=false -t "registry.heroku.com/$MATCHER_APP/web" ./matching-algorithm
docker push "registry.heroku.com/$MATCHER_APP/web"
heroku container:release web --app "$MATCHER_APP"

docker buildx build --platform linux/amd64 --provenance=false --sbom=false \
  --output type=docker,oci-mediatypes=false -t "registry.heroku.com/$API_APP/web" ./backend
docker push "registry.heroku.com/$API_APP/web"
heroku container:release web --app "$API_APP"
```

Confirm that each released app has one web dyno running in its Resources tab.
Check `/api/health` on the matcher and API HTTPS origins. If a process does not
start, check its logs with `heroku logs --tail --app <app-name>`.

### 3. Migrate and initialize the demo database

```sh
heroku run --app "$API_APP" node dist/database/migrate.js
heroku run --app "$API_APP" bash scripts/seed-demo.sh
```

Run the migration command after subsequent API releases that add migrations.
It uses the compiled runner in the image and skips versions already applied.
Seed only the demo database. The seed includes sample records and a demo
organization. It does not provide a password-enabled account.

For browser sign-in, create one demo administrator after seeding. Start an
interactive one-off dyno with `heroku run --app "$API_APP" bash`, then run:

```bash
read -r -p 'Demo admin email: ' DEMO_ADMIN_EMAIL
read -r -s -p 'Demo admin password (at least 16 characters): ' DEMO_ADMIN_PASSWORD
printf '\n'
export DEMO_ADMIN_EMAIL DEMO_ADMIN_PASSWORD
node scripts/create-demo-admin.mjs
unset DEMO_ADMIN_EMAIL DEMO_ADMIN_PASSWORD
exit
```

Use a unique credential for this demo account. The setup command stores a
password hash and leaves existing users untouched. Verify API dependencies at
`/api/v1/system/health` on the API origin before releasing the website.

### 4. Release the website and verify

```sh
docker buildx build --platform linux/amd64 --provenance=false --sbom=false \
  --output type=docker,oci-mediatypes=false -t "registry.heroku.com/$WEB_APP/web" ./web
docker push "registry.heroku.com/$WEB_APP/web"
heroku container:release web --app "$WEB_APP"
```

Open the website's HTTPS URL, check `/healthz` and `/api/health` on that
origin, then sign in with the demo account. Verify Identity Records loads the
fictional seed and run a name comparison to check the full path to FastAPI.

See Heroku's [Container Registry instructions](https://devcenter.heroku.com/articles/container-registry-and-runtime)
and [Postgres connection guide](https://devcenter.heroku.com/articles/connecting-heroku-postgres).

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
- Basic staff sign-in and role checks exist. Use fictional records only while
  authentication coverage, audit logging and production hardening are incomplete.
