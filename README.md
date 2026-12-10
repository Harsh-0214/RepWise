# RepWise

<img src="docs/design/logo.png" alt="RepWise logo" width="480">

[![CI](https://github.com/Harsh-0214/RepWise/actions/workflows/ci.yml/badge.svg)](https://github.com/Harsh-0214/RepWise/actions/workflows/ci.yml)

A gym and health tracker you can install on your phone: log workouts and health metrics, see your progress, and get a weekly AI coach report.

**Live app:** https://repwise-rust.vercel.app · **API docs:** https://repwise-api-849004478098.us-central1.run.app/docs

> **Status: Milestone 4 (health metrics).** You can sign up, build workout templates, run a workout in the gym (log sets fast, rest timer), look back at past workouts, see your records and progress charts, and log bodyweight, sleep, water and body measurements with 7-day trends.

![RepWise screens in dark mode](docs/design/after-dark.png)

## Features so far

- **Accounts:** sign up and log in with email and password. You stay signed in for 30 days on that device.
- **Exercise library:** 134 common lifts, searchable by name and filterable by muscle group. Add custom exercises that only you can see.
- **Workout templates:** save a routine like "Push day" with target sets and a rep range for each exercise.
- **Workout logging:** start empty or from a template, log weight × reps (optional RPE, warm-up flag) with the last set's numbers pre-filled and ± plate buttons, delete a mistake, add exercises on the fly, and finish to save. Sets appear on screen instantly and save in the background.
- **Rest timer:** starts after every set (90 s, adjust ±15 s), keeps correct time if the phone sleeps, and vibrates when rest is over.
- **History:** every finished workout with duration, sets and volume; open one to see all sets, add notes or delete it.
- **Progress:** working sets per week (bar chart), this week's sets per muscle group, and for each exercise its records (best estimated 1RM, heaviest set, most reps, best session volume) plus an estimated-1RM line chart. Charts are hand-drawn SVG, no chart library.
- **Health:** a daily log of bodyweight, sleep, water and body measurements (waist, chest, hips, arm, thigh). Shows 7-day averages and the change from last week, a bodyweight chart with its 7-day average line, and a sleep chart. Pick any past day to fix or fill it in.
- **Profile:** name, kg or lb, main goal, time zone. Weights are stored in kg and shown in your unit.
- **Your data:** download everything as a JSON file, or delete your account and all its data.

## Tech stack

| Part | Technology |
|---|---|
| Web app | Next.js (React) with TypeScript, plain CSS (CSS Modules) |
| API | Python, FastAPI |
| Database | PostgreSQL, hand-written SQL (no ORM), migrations as plain `.sql` files |
| Tests | PyTest (API), Node.js built-in test runner (web logic) |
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

The browser only ever talks to the web app's own address. Requests to `/api/...` are forwarded by Next.js to the FastAPI service (a "rewrite" in `web/next.config.ts`). Because the page and the API look like the same site to the browser, the sign-in cookie is a normal first-party cookie, which Safari and Chrome both accept.

## Look and feel

Dark-first design with a "volt" yellow-green brand color, one variable font (Archivo), 48 px minimum tap targets and big steppers for logging between sets, and short, purposeful animations that switch off when your phone asks for reduced motion. Light mode follows your phone's setting. The logo, app icons and share images are original and hand-drawn in SVG. Details: [docs/DESIGN.md](docs/DESIGN.md).

## Design decisions

**Sign-in uses server-side sessions, not JWTs.** When you log in, the API creates a random 256-bit token, stores only its SHA-256 hash in the `sessions` table, and sends the token to the browser in a cookie that is:
- `HttpOnly`, so JavaScript (and any XSS bug) can't read it,
- `Secure`, so it only travels over HTTPS,
- `SameSite=Lax`, so other sites can't make your browser send it with a form post (CSRF).

Logging out deletes the row, so the token stops working at once. A JWT can't be revoked before it expires without extra machinery, and needs a library this project doesn't otherwise use.

**Passwords are hashed with scrypt** from Python's standard library, with a random salt per password. Login gives the same error, and takes the same time, for an unknown email and a wrong password, so it doesn't reveal who has an account.

**Every query for user data filters by the signed-in user's id.** Tests sign in as two users and check that neither can see or change the other's data (`api/tests/`).

**Progress math is plain, tested Python** (`api/app/progress.py`). Estimated 1RM uses the Epley formula, weight × (1 + reps / 30); warm-up sets never count towards records or volume. Records are computed from your sets on request, not stored, so they can never go out of date.

**Bodyweight is shown as a 7-day average** (`api/app/metrics.py`), because daily weight swings by a kilo or more with water and food. Missed days are skipped rather than counted as zero. A day is one row (`UNIQUE (user_id, date)`), and saving a day again is an "upsert" (`INSERT ... ON CONFLICT DO UPDATE`), so double-tapping Save can never create duplicates.

**Errors always look the same:** `{"detail": "a readable message"}` with the right status code (401 not signed in, 403 not allowed, 404 not found, 409 already exists, 422 invalid input).

## API endpoints

Full interactive docs at `/docs` on the API. Everything except `/health` and `/auth/*` needs you to be signed in.

| Method and path | What it does |
|---|---|
| `POST /auth/register` | Create an account and sign in |
| `POST /auth/login` | Sign in |
| `POST /auth/logout` | Sign out (deletes the session) |
| `GET /me` · `PATCH /me` | Read or update your profile |
| `GET /me/export` | Download all your data as JSON |
| `DELETE /me` | Delete your account and all its data (needs your password) |
| `GET /exercises?q=&muscle=&limit=&offset=` | Built-in plus your custom exercises |
| `POST /exercises` | Add a custom exercise |
| `GET /templates` · `POST /templates` | List or create workout templates |
| `GET/PATCH/DELETE /templates/{id}` | Read, rename or change exercises, delete |
| `POST /workouts` | Start a workout (optionally from a template) |
| `GET /workouts/active` | The workout in progress, or `null` |
| `GET /workouts?from=&to=&limit=&offset=` | Finished workouts, newest first |
| `GET/PATCH/DELETE /workouts/{id}` | Read, add notes or finish, delete |
| `POST /workouts/{id}/sets` | Log a set |
| `PATCH/DELETE /sets/{id}` | Fix or remove a set |
| `GET /progress/exercises` | Exercises you've logged, most recent first |
| `GET /progress/exercise/{id}` | One exercise: best set and est. 1RM per session, plus records |
| `GET /progress/volume?weeks=` | Working sets and kg per muscle group per week |
| `PUT /metrics/{date}` | Save a day's health log (creates or replaces that day) |
| `GET /metrics?from=&to=` | Logged days with the 7-day bodyweight average (default: last 30 days) |
| `GET /metrics/summary` | This week's averages and the change from last week |
| `GET/DELETE /metrics/{date}` | Read or delete one day |

## Database

Tables so far: `users`, `sessions`, `exercises`, `workout_templates`, `template_exercises`, `workouts`, `workout_sets`, `body_metrics`. Each change is a numbered file in [`api/migrations/`](api/migrations/).

Weights are stored in kilograms only (`weight_kg`), so every sum and comparison uses one unit; the web app converts for people who prefer pounds (`web/src/lib/units.ts`).

Indexes, and the query each one serves:
- `workouts (user_id, started_at)`: a user's workout history, newest first.
- `workout_sets (exercise_id, completed_at)`: one exercise's sets over time, for progress charts.
- `workout_sets (workout_id)`: all sets of one workout.

## Folder layout

```
api/                  FastAPI service
  app/main.py         creates the app and plugs in each group of routes
  app/auth.py         register, login, logout, and the "must be signed in" check
  app/security.py     password hashing and session tokens
  app/progress.py     estimated 1RM, best set, volume and records (pure functions)
  app/metrics.py      7-day averages and trends for health data (pure functions)
  app/errors.py       one error format for every failure
  app/routers/        the other endpoints, one file per area (users, exercises, templates, workouts, progress, metrics)
  app/config.py       reads settings from environment variables
  app/db.py           opens database connections
  app/migrate.py      applies the .sql files in migrations/
  migrations/         one .sql file per database change
  tests/              PyTest tests
web/                  Next.js app
  src/app/            pages (App Router), one folder per URL
  src/components/     reusable React components
  src/lib/            API client, types and small helpers (with *.test.ts tests)
  src/app/globals.css design tokens (colors, type, spacing, motion) and shared classes
  public/icons/       app icons for phones (the manifest is src/app/manifest.ts)
docs/                 project plan, deploy guide, GCP notes and the design system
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

Open http://localhost:3000 and create an account. The web app forwards `/api/...` to the API on port 8000.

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
npm test                           # unit tests (Node's built-in test runner)
npm run build
```

## Database changes

Add a new file in `api/migrations/` named with the next number, like `0005_add_coach_reports.sql`, containing plain SQL. It runs automatically when the API starts. To run it by hand: `cd api && python -m app.migrate`. Never edit a migration that has already run; add a new one.

## Settings

All settings come from environment variables, listed with safe local values in [`.env.example`](.env.example). Real `.env` files are git-ignored, so secrets never get committed.

## Deploy

Step-by-step guide for Vercel and Google Cloud, set up to cost $0 a month: [docs/DEPLOY.md](docs/DEPLOY.md). Google needs a credit card on file even for the free tier, and the guide starts with a $1 budget alert. The web app redeploys on Vercel on every push to `main`; the API is redeployed with three commands (in the guide).

**Heads up, cold starts:** Cloud Run scales the API to zero when idle, so the first request after a quiet spell takes a couple of seconds.

New to Google Cloud? [docs/GCP_NOTES.md](docs/GCP_NOTES.md) explains each GCP piece in plain language, with common interview questions. A no-card alternative (Render + Neon) is in [docs/DEPLOY_RENDER.md](docs/DEPLOY_RENDER.md).

## Roadmap

- [x] 0. Setup: monorepo, Docker Compose, CI
- [x] 1. Accounts and exercise library
- [x] 2. Workout logging
- [x] 3. History and progress charts
- [x] 4. Health metrics
- [ ] 5. AI coach with guardrails and tests
- [ ] 6. Installable app with offline logging
- [ ] 7. Real users, monitoring and hardening

Later: photo calorie tracking, wearables sync.

Full plan: [docs/GymApp_Project_Plan.md](docs/GymApp_Project_Plan.md).
