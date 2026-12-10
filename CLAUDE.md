# CLAUDE.md: Repwise (gym and health tracker)

Read `docs/GymApp_Project_Plan.md` for the full plan. This file is the short list of rules to follow in every session.

## What this is
A portfolio project to help the owner (Harsh) get a software engineering job. It must be a real app with real users, deployed and tested, and the owner must be able to explain every part of it in an interview.

## Working rules
- Work one milestone at a time, in the order in the plan. Do not start the next milestone without being asked.
- Make small steps. After creating or changing a file, explain it in one or two sentences so the owner learns it.
- Prefer simple, readable code over clever code. Add a short comment only where the reason is not obvious.
- Ask before adding a new dependency, a new service or anything that costs money.
- **Only use technologies on Harsh's resume** (list below). If something else seems unavoidable, flag it and ask first. Exceptions in use: TypeScript (Harsh is adding it to his resume); ESLint and Ruff as dev-only linters (Harsh agreed); Vercel for web hosting (Harsh agreed); Pydantic (ships with FastAPI); uvicorn (FastAPI's server); psycopg (the Postgres driver); httpx2 (test-only, used by FastAPI's TestClient). The last four are flagged as unavoidable.
- Update the README with every change that affects setup, layout or behavior. Keep it easy to follow.

## Stack
- `web/`: Next.js (App Router, React), TypeScript, plain CSS (CSS Modules). PWA. No Tailwind or UI/chart libraries.
- `api/`: FastAPI, PostgreSQL with hand-written SQL through psycopg (no ORM). Migrations are numbered `.sql` files in `api/migrations/`, applied by `python -m app.migrate`. PyTest for tests.
- Docker Compose for local dev (api and postgres). GitHub Actions for CI.
- Hosting: web on Vercel (Hobby), API on GCP Cloud Run, Postgres in Docker on a free GCP e2-micro VM (standard disk, no external IP). See `docs/DEPLOY.md`. A no-card Render + Neon fallback is in `docs/DEPLOY_RENDER.md`.
- **Harsh pays nothing.** Everything must stay inside free tiers. GCP needs a card on file (Harsh accepted), but spend must stay $0: never suggest or create a paid resource (Cloud SQL, static or external IPs, Cloud NAT, load balancers, balanced/SSD disks, paid plans). Flag anything that could cost money before doing it.
- AI coach uses the Anthropic API from the server only.

Resume technologies: Python, Java, JavaScript, C, C++, SQL; GCP, AWS, Docker, Kubernetes (GKE), GitHub Actions, Jenkins, Ansible, Grafana, Linux; PostgreSQL, MySQL, SQLite, BigQuery, GCP Pub/Sub, Dataflow, FastAPI, Django, REST APIs; React, Next.js, Node.js, Express.js, Spring Boot; Git, Postman, Anthropic API, n8n; PyTest, JUnit; plus TypeScript.

## Hard rules
1. **Tests.** Every new endpoint and every pure function gets a test. CI must pass before a milestone is done.
2. **User isolation.** Every SQL query for user data filters by the signed-in `user_id`. Keep tests that prove user A cannot read or change user B's data.
3. **Secrets.** Never commit secrets. Use environment variables and keep `.env.example` current. Never log passwords, tokens or API keys.
4. **Migrations.** Schema changes go in a new numbered `.sql` file in `api/migrations/` (never edit one that has run), and they should be additive (add columns and tables, do not drop data).
5. **SQL safety.** Always pass values as query parameters (`%s`), never build SQL with f-strings or string concatenation.
6. **Validation.** Validate all input with Pydantic. Return consistent error responses and correct status codes.
7. **AI coach.** Progression math lives in tested Python code. The model only explains and suggests within limits enforced in code. Validate model output against a Pydantic schema, retry once, then fall back to the deterministic result. Rate limit and cache coach calls. No medical advice.
8. **Health data is sensitive.** Keep the privacy page, data export and account deletion working.
9. **Honest claims.** Do not put numbers (users, coverage, sets logged) in the README or resume that the app cannot show.

## Definition of done for a milestone
- Feature works on a phone-sized screen.
- Tests written and passing locally and in CI.
- Deployed (not only running locally).
- README updated if setup or behavior changed.
- Short summary of what changed and what to check next.
