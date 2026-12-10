# Gym and Health Tracker: Project Plan

Working name: **Repwise** (rename freely). Built as an installable web app (PWA). Version 1 covers workout logging, health metrics and an AI coach. Photo calorie tracking is version 2.

## 1. Why this project, and what it has to prove

The goal is a project that gets you interviews, so the plan is built around what a hiring manager looks for:

- A real product with real users, even 10 to 20 friends, so your resume can say "used by N people".
- A full stack you can explain end to end: frontend, API, database, auth, deployment, tests, CI.
- An AI feature that is built responsibly (the model never does the math, output is validated, cost is capped).
- A live link a recruiter can open on a phone in 10 seconds, plus a clear README.

Rule for the whole build: you must be able to explain every file. Use Claude Code to move faster, but read what it writes and be ready to walk through it.

## 2. Scope

### In version 1
1. **Workout logging.** Pick or build a workout, log sets (weight, reps, optional RPE), use a rest timer, see history, personal records and progress charts.
2. **Health metrics.** Log bodyweight, sleep hours, water and a few body measurements. See trends and a 7-day average.
3. **AI coach.** A weekly report and a next-workout suggestion based on your logged data.
4. **Accounts.** Email and password sign-in, each user sees only their own data.
5. **Installable PWA.** Add to home screen, fast on a phone, logging works with a bad gym connection.

### Out of version 1 (write these in the README as "roadmap")
- Photo calorie tracking (version 2: camera upload, vision model estimates foods and macros, user corrects before saving).
- Social features, leaderboards, wearables sync, payments, native app.

## 3. Stack

| Layer | Choice | Why |
|---|---|---|
| Frontend | Next.js (App Router) + TypeScript + plain CSS (CSS Modules) | Matches your Strive and UEI work; TypeScript is the one addition to the resume |
| Charts | Hand-built SVG chart components in React | No chart library needed for line and bar charts, and it's a good thing to explain |
| Backend API | FastAPI (Python) + Pydantic | Your strongest backend stack, typed request and response models |
| Database | PostgreSQL in Docker on a free GCP e2-micro VM | Real relational data, you already know it, $0 |
| SQL and migrations | Hand-written SQL via psycopg, numbered `.sql` migration files with a small runner | Shows you know SQL and how migrations work, not just an ORM |
| Auth | Email and password, passwords hashed with Python's built-in `hashlib.scrypt`, short-lived access token + refresh token in an httpOnly cookie | You can explain the security choices in an interview |
| AI | Anthropic API with structured (JSON) output validated by Pydantic | Matches your resume skills |
| Tests | PyTest (API), Node.js built-in test runner `node:test` (UI logic) | Most student projects have none, so this stands out |
| CI | GitHub Actions: lint, type-check, tests on every pull request | Same tool as MoneyPrinter |
| Local dev | Docker Compose (api + postgres) | Reproducible setup, one command |
| Hosting | Web on Vercel (Hobby); API on GCP Cloud Run; Postgres on a GCP Compute Engine e2-micro VM | $0 a month on free tiers; GCP and Docker are on your resume |
| Monitoring | GCP Cloud Logging for errors, Grafana dashboard over usage queries in Postgres | Grafana is on your resume and gives you real usage numbers |

Keep the API separate from Next.js (do not put the business logic in Next.js route handlers). A separate backend is what makes this look like a real backend project.

## 4. Architecture

```
Phone / browser (PWA)
   Next.js app  ──HTTPS──>  FastAPI service  ──>  PostgreSQL
   (Vercel)                 (GCP Cloud Run)          (Docker on GCP VM)
                                   │
                                   └──>  Anthropic API (coach only)
```

- The frontend calls the API with a typed client. Generate the TypeScript types from the FastAPI OpenAPI schema so the two sides cannot drift.
- All coach calls happen on the server. The API key never reaches the browser.
- Workout logging is the hot path. Keep it to one request per set and save instantly on the screen (optimistic update), then sync.

## 5. Data model

All tables have `id`, `created_at`, `updated_at`. All user data has `user_id` and every query filters on it.

- **users**: email (unique), password_hash, display_name, units (kg or lb), timezone, goal (strength, muscle, fat loss, general)
- **exercises**: name, muscle_group, equipment, is_custom, owner_user_id (null for the built-in library). Seed 100 to 150 common lifts.
- **workout_templates**: user_id, name (for example "Push day")
- **template_exercises**: template_id, exercise_id, position, target_sets, target_rep_min, target_rep_max
- **workouts** (one session): user_id, template_id (nullable), started_at, ended_at, notes
- **workout_sets**: workout_id, exercise_id, set_number, weight, reps, rpe (nullable), is_warmup, completed_at
- **body_metrics**: user_id, date, weight, sleep_hours, water_ml, waist_cm and other measurements (all nullable). Unique on (user_id, date).
- **coach_reports**: user_id, week_start, input_summary (JSON, what the model saw), output (JSON, what it returned), model, created_at, tokens_used. Storing input and output lets you debug and evaluate the coach.

Indexes to add and mention in the README: `workout_sets(exercise_id, completed_at)`, `workouts(user_id, started_at)`, `body_metrics(user_id, date)`.

Derived data (computed, not stored): personal records (best weight x reps and estimated 1-rep max per exercise), weekly volume per muscle group, streaks.

## 6. API surface (version 1)

```
POST /auth/register          POST /auth/login          POST /auth/refresh      POST /auth/logout
GET  /me                     PATCH /me

GET  /exercises?q=&muscle=   POST /exercises (custom)

GET/POST /templates          PATCH/DELETE /templates/{id}

POST /workouts               GET /workouts?from=&to=   GET /workouts/{id}      PATCH /workouts/{id}
POST /workouts/{id}/sets     PATCH/DELETE /sets/{id}

GET  /progress/exercise/{id}     (history, PRs, est. 1RM over time)
GET  /progress/volume?weeks=     (weekly volume by muscle group)

PUT  /metrics/{date}         GET /metrics?from=&to=

POST /coach/weekly-report    GET /coach/reports
POST /coach/next-workout
```

Use proper status codes, pagination on list endpoints, and a consistent error format. Document it automatically (FastAPI's /docs page is part of the demo).

## 7. The AI coach (the part to get right)

**Principle: code does the math, the model does the explaining.** This is the design story to tell in interviews.

1. **Deterministic engine (no AI).** Write plain, unit-tested functions that compute progression: double progression (when you hit the top of the rep range on all sets, add the smallest weight increment next time), flag stalled lifts (no progress in 3 sessions), detect low weekly volume for a muscle group, and compute adherence (planned vs completed sessions).
2. **Summarize, then call the model.** Build a compact JSON summary of the last 4 weeks (not raw rows) and send it with a tight system prompt.
3. **Structured output.** Ask for JSON that matches a Pydantic schema (summary, wins, concerns, next_week_plan with exercise, weight, reps). Validate it. If it fails validation, retry once, then fall back to the deterministic result alone.
4. **Guardrails.** The model may not change weights by more than a set percentage from the engine's number (enforce in code, not in the prompt). No medical advice: if the user reports pain or an injury, say so and suggest seeing a professional. Add a short "this is not medical advice" line.
5. **Cost and abuse control.** Rate limit per user (for example 5 reports per day), cache a report for the same week and data, set a max token limit, log tokens used.
6. **Evals.** Keep 10 to 15 fixed example histories (stalled lifter, beginner, skipping workouts, missing data) and a test that checks the output is valid and obeys the guardrails. This is rare in student projects and very interview-friendly.

## 8. PWA and offline behavior

- Web app manifest, icons and a hand-written service worker (no PWA library) so it installs to the home screen.
- Logging must survive a bad gym connection: queue set writes locally (IndexedDB) and sync when online. Show a small "syncing" indicator. Keep it simple: queue and retry, with idempotency keys on the API so a retry never double-saves a set.
- Mobile-first layout, large tap targets, number inputs with the numeric keypad, rest timer that keeps running with the screen locked as best the browser allows.

## 9. Milestones

Assume part-time work. Each milestone ends with something deployed, not just code on your laptop.

| # | Milestone | Done when |
|---|---|---|
| 0 | Setup | Repo, monorepo folders (`web/`, `api/`), Docker Compose, CI running, "hello" deployed (web on Vercel, API on Cloud Run, DB on a GCP VM), `CLAUDE.md` in the repo |
| 1 | Auth and exercise library | Register, log in, seeded exercises, protected routes, tests for auth and user isolation |
| 2 | Workout logging (core) | Start a workout, add exercises, log sets fast, rest timer, finish and save |
| 3 | History and progress | Workout history, per-exercise PRs and est. 1RM, volume chart |
| 4 | Health metrics | Daily log for weight, sleep, water, measurements, trend charts |
| 5 | AI coach | Deterministic engine with tests, weekly report, next-workout suggestion, guardrails, evals |
| 6 | PWA and offline | Installable, queued set writes, idempotency keys |
| 7 | Real users and hardening | 10 to 20 real users, error monitoring and analytics live, rate limiting, security pass, README with screenshots and demo video |

Plan for about 6 to 8 weeks part-time. Get to milestone 2 as early as possible and start using it yourself in the gym. Real use will tell you what to fix.

## 10. Getting real users (this is what makes it count)

- Use it yourself from the first working version.
- Ask 10 to 20 people: gym friends, classmates, the Ontario Tech Engineering Society, a couple of Strive clients who train. Send a link, not a pitch.
- Add the analytics and error monitoring before you invite people so the numbers are real.
- Collect a few short quotes or feedback notes. Fix the top three complaints and mention that in your write-up.
- Track: signups, weekly active users, workouts logged, sets logged, coach reports generated. Only claim numbers you can show.

## 11. Security and privacy checklist

- Hash passwords (`hashlib.scrypt`), never log them or tokens.
- Every query scoped by `user_id`. Write a test that user A cannot read or edit user B's data.
- httpOnly, secure, same-site cookies for the refresh token. CORS restricted to your frontend origin.
- Input validation with Pydantic, rate limiting on login and coach endpoints.
- Secrets in environment variables, not in the repo. Add a `.env.example`.
- Health data is sensitive. Add a short privacy page, an "export my data" and a "delete my account" action.
- Backups: a scheduled `pg_dump` from the database VM to Cloud Storage, and note it in the README.

## 12. Testing and quality

- API: pytest with a test database. Cover auth, user isolation, set logging, PR calculation, progression engine, coach validation.
- UI: `node:test` for logic (formatting, unit conversion, offline queue). An end-to-end browser test needs a tool not on the resume (e.g. Playwright), so decide on it at Milestone 7.
- CI blocks merges when tests, lint (ruff, eslint) or type checks (tsc) fail.
- Target roughly 70 percent coverage on the API and say the real number in the README.

## 13. README checklist (recruiters read this first)

1. One-sentence pitch and a live link, plus a demo account or "try it" button.
2. Screenshots or a 60-second demo video (phone view).
3. Architecture diagram and the stack table.
4. "Design decisions" section: why a separate API, why double progression in code, how the coach is validated, how offline sync is idempotent.
5. How to run it locally in three commands.
6. Test and CI badges.
7. Roadmap (photo calorie tracking, wearables).

## 14. Resume bullets (fill the blanks with real numbers only)

Format: accomplished X, measured by Y, by doing Z.

- Shipped a workout and health tracking web app used by **[N]** people, logging **[N]** sets over **[N]** weeks, by building a Next.js PWA with a FastAPI and PostgreSQL backend deployed on [host].
- Kept coach suggestions safe and consistent across **[N]** test histories by computing progression in tested Python code and using the Anthropic API only for validated, structured explanations.
- Prevented lost sets on poor gym connections by queueing writes offline and syncing them with idempotency keys.
- Held **[N]%** test coverage and blocked broken merges by adding PyTest and Node.js test suites to a GitHub Actions pipeline.

Project line for the heading: **Repwise (Gym and Health Tracker)** | Next.js, TypeScript, FastAPI, PostgreSQL, Docker, GCP, GitHub Actions, Anthropic API, with the GitHub link.

## 15. Interview talking points to prepare

- Why a separate API instead of Next.js route handlers?
- How do you keep one user from seeing another user's data (and how do you test it)?
- Why does the model not do the progression math? What happens when it returns bad JSON?
- How does offline logging avoid duplicate sets?
- What would you change to scale to 100,000 users (indexes, pagination, caching, background jobs for reports)?
- How do you handle the sensitivity of health data?

## 16. Version 2: photo calorie tracking

Do this after version 1 is live and has users. Plan in short:

- Camera upload (resize and compress on the device) to the API, stored in private object storage with short-lived URLs.
- A vision model returns a list of foods with portion estimates and calories and macros as structured JSON. Cross-check against a nutrition database (USDA FoodData Central or Open Food Facts) instead of trusting the model's numbers.
- Always show the result as an editable estimate with a confidence note. The user confirms or corrects before it is saved.
- Track how often users correct the estimate. That is a real metric to report.
- Be honest in the UI and README that photo estimates are approximate.

## 17. Risks

- **Scope creep.** Finish milestone 2 before touching the coach. Photo tracking waits for version 2.
- **No users.** Start inviting people at milestone 2, not at the end.
- **AI cost.** Rate limits and caching from day one.
- **"Claude wrote it" problem.** Read and explain every piece. Write the progression engine and its tests yourself or step through them line by line.
- **Health data liability.** Keep the medical disclaimer, no diagnosis, no extreme diet advice.

## 18. First message for the new Claude Code chat

Paste this after creating the empty GitHub repo and opening it in Claude Code:

> I'm building Repwise, a gym and health tracker, as a portfolio project to get a software engineering job. Read `GymApp_Project_Plan.md` and `CLAUDE.md` in this repo first. We are working on **Milestone 0: setup**. Create a monorepo with `web/` (Next.js, TypeScript, plain CSS) and `api/` (FastAPI, raw SQL migrations, pytest), a `docker-compose.yml` with the API and Postgres, a GitHub Actions workflow that runs lint, type checks and tests, a `.env.example`, and a README skeleton. Work in small steps, explain each file you create in a sentence or two, and wait for my go-ahead before moving to the next milestone.
