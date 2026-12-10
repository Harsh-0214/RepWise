# Repwise

[![CI](https://github.com/Harsh-0214/RepWise/actions/workflows/ci.yml/badge.svg)](https://github.com/Harsh-0214/RepWise/actions/workflows/ci.yml)

A gym and health tracker you can install on your phone: log workouts and health metrics, see your progress, and get a weekly AI coach report.

> Status: **Milestone 0 (setup)**. No features yet. Live link coming once the app is deployed.

## Stack

| Layer | Choice |
|---|---|
| Frontend | Next.js (App Router), TypeScript, Tailwind (`web/`) |
| Backend API | FastAPI, Pydantic (`api/`) |
| Database | PostgreSQL, SQLAlchemy 2, Alembic migrations |
| Tests | pytest |
| CI | GitHub Actions: lint, type checks, tests on every pull request |
| Hosting | Vercel (web), Render (API), Neon (Postgres) |

## Architecture

```
Phone / browser (PWA)
   Next.js app  ──HTTPS──>  FastAPI service  ──>  PostgreSQL
   (Vercel)                 (Render)                (Neon)
                                   │
                                   └──>  Anthropic API (coach only)
```

The API is a separate service, not Next.js route handlers, so business logic, auth and the coach all live in one tested Python backend.

## Run it locally

You need Docker and Node.js 22.

```bash
docker compose up --build                 # Postgres + API on http://localhost:8000
cd web && npm install && npm run dev      # web app on http://localhost:3000
```

The home page shows "API is up" when the web app can reach the API. API docs are at http://localhost:8000/docs.

To run checks the same way CI does:

```bash
cd api && python -m venv .venv && . .venv/bin/activate && pip install -r requirements-dev.txt
ruff check . && mypy app tests && pytest
cd ../web && npm run lint && npm run typecheck
```

Copy `.env.example` to set environment variables. Real `.env` files are git-ignored.

## Design decisions

_To be filled in as they are made: separate API, progression math in code, coach validation, idempotent offline sync._

## Roadmap

- [x] 0. Setup: monorepo, Docker Compose, CI
- [ ] 1. Auth and exercise library
- [ ] 2. Workout logging
- [ ] 3. History and progress charts
- [ ] 4. Health metrics
- [ ] 5. AI coach with guardrails and evals
- [ ] 6. Installable PWA with offline logging
- [ ] 7. Real users, monitoring and hardening

Later (version 2): photo calorie tracking, wearables sync.

See [docs/GymApp_Project_Plan.md](docs/GymApp_Project_Plan.md) for the full plan and [docs/DEPLOY.md](docs/DEPLOY.md) for deployment.
