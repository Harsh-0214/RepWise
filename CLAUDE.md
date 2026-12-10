# CLAUDE.md: Repwise (gym and health tracker)

Read `docs/GymApp_Project_Plan.md` for the full plan. This file is the short list of rules to follow in every session.

## What this is
A portfolio project to help the owner (Harsh) get a software engineering job. It must be a real app with real users, deployed and tested, and the owner must be able to explain every part of it in an interview.

## Working rules
- Work one milestone at a time, in the order in the plan. Do not start the next milestone without being asked.
- Make small steps. After creating or changing a file, explain it in one or two sentences so the owner learns it.
- Prefer simple, readable code over clever code. Add a short comment only where the reason is not obvious.
- Ask before adding a new dependency, a new service or anything that costs money.

## Stack
- `web/`: Next.js (App Router), TypeScript, Tailwind, Recharts. PWA.
- `api/`: FastAPI, Pydantic, SQLAlchemy 2, Alembic, PostgreSQL. pytest for tests.
- Docker Compose for local dev (api and postgres). GitHub Actions for CI.
- AI coach uses the Anthropic API from the server only.

## Hard rules
1. **Tests.** Every new endpoint and every pure function gets a test. CI must pass before a milestone is done.
2. **User isolation.** Every database query for user data filters by the signed-in `user_id`. Keep tests that prove user A cannot read or change user B's data.
3. **Secrets.** Never commit secrets. Use environment variables and keep `.env.example` current. Never log passwords, tokens or API keys.
4. **Migrations.** Schema changes go through Alembic, and they should be additive (add columns and tables, do not drop data).
5. **Validation.** Validate all input with Pydantic. Return consistent error responses and correct status codes.
6. **AI coach.** Progression math lives in tested Python code. The model only explains and suggests within limits enforced in code. Validate model output against a Pydantic schema, retry once, then fall back to the deterministic result. Rate limit and cache coach calls. No medical advice.
7. **Health data is sensitive.** Keep the privacy page, data export and account deletion working.
8. **Honest claims.** Do not put numbers (users, coverage, sets logged) in the README or resume that the app cannot show.

## Definition of done for a milestone
- Feature works on a phone-sized screen.
- Tests written and passing locally and in CI.
- Deployed (not only running locally).
- README updated if setup or behavior changed.
- Short summary of what changed and what to check next.
