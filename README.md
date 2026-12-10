# Repwise

[![CI](https://github.com/Harsh-0214/RepWise/actions/workflows/ci.yml/badge.svg)](https://github.com/Harsh-0214/RepWise/actions/workflows/ci.yml)

A gym and health tracker you can install on your phone: log workouts and health metrics, see your progress, and get a weekly AI coach report.

> **Status: Milestone 0 (setup).** No features yet. The home page only checks that it can reach the API. Live link coming once it's deployed.

## Tech stack

| Part | Technology |
|---|---|
| Web app | Next.js (React) with TypeScript, plain CSS (CSS Modules) |
| API | Python, FastAPI |
| Database | PostgreSQL, hand-written SQL (no ORM), migrations as plain `.sql` files |
| Tests | PyTest |
| CI | GitHub Actions |
| Local dev | Docker Compose |
| Hosting | Web on Vercel; API on Google Cloud Run; Postgres in Docker on a Google Compute Engine VM (all free tiers) |

## How it fits together

```
Phone / browser
   │
   ▼
Next.js web app  ──HTTPS──▶  FastAPI API  ──SQL──▶  PostgreSQL
(Vercel)                     (GCP Cloud Run)        (Docker on a GCP VM)
```

The API is its own service instead of living inside Next.js, so all business logic, auth and data access sit in one tested Python backend.

## Folder layout

```
api/                  FastAPI service
  app/main.py         the app and its endpoints (just /health for now)
  app/config.py       reads settings from environment variables
  app/db.py           opens database connections
  app/migrate.py      applies the .sql files in migrations/
  migrations/         one .sql file per database change
  tests/              PyTest tests
web/                  Next.js app
  src/app/            pages (App Router)
  src/components/     reusable React components
docs/                 project plan, deploy guide and GCP notes
docker-compose.yml    runs Postgres and the API locally
.github/workflows/    CI: lint, type check, tests
```

## Run it locally

You need [Docker](https://docs.docker.com/get-docker/) and [Node.js 22](https://nodejs.org/).

**1. Start the database and API**

```bash
docker compose up --build
```

The API is now at http://localhost:8000. Check http://localhost:8000/health shows `{"status":"ok"}`, and see all endpoints at http://localhost:8000/docs.

**2. Start the web app** (in a second terminal)

```bash
cd web
npm install
npm run dev
```

Open http://localhost:3000. It should say **API is up**.

## Run the checks

These are the same checks CI runs on every pull request.

**API** (keep `docker compose up` running, the database tests need it):

```bash
cd api
python -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install -r requirements-dev.txt
ruff check .                       # lint
pytest                             # tests
```

**Web:**

```bash
cd web
npm run lint
npm run typecheck
npm run build
```

## Database changes

Add a new file in `api/migrations/` named with the next number, like `0001_create_users.sql`, containing plain SQL. It runs automatically when the API starts. To run it by hand: `cd api && python -m app.migrate`. Never edit a migration that has already run; add a new one.

## Settings

All settings come from environment variables, listed with safe local values in [`.env.example`](.env.example). Real `.env` files are git-ignored, so secrets never get committed.

## Deploy

Step-by-step guide for Vercel and Google Cloud, set up to cost $0 a month: [docs/DEPLOY.md](docs/DEPLOY.md). Google needs a credit card on file even for the free tier, and the guide starts with a $1 budget alert. The web app redeploys on Vercel on every push to `main`; the API is redeployed with three commands (in the guide).

**Heads up, cold starts:** Cloud Run scales the API to zero when idle, so the first request after a quiet spell takes a couple of seconds.

New to Google Cloud? [docs/GCP_NOTES.md](docs/GCP_NOTES.md) explains each GCP piece in plain language, with common interview questions. A no-card alternative (Render + Neon) is in [docs/DEPLOY_RENDER.md](docs/DEPLOY_RENDER.md).

## Roadmap

- [x] 0. Setup: monorepo, Docker Compose, CI
- [ ] 1. Accounts and exercise library
- [ ] 2. Workout logging
- [ ] 3. History and progress charts
- [ ] 4. Health metrics
- [ ] 5. AI coach with guardrails and tests
- [ ] 6. Installable app with offline logging
- [ ] 7. Real users, monitoring and hardening

Later: photo calorie tracking, wearables sync.

Full plan: [docs/GymApp_Project_Plan.md](docs/GymApp_Project_Plan.md).
