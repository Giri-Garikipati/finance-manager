# Finance Manager: project rules for Claude Code

## About me
- I'm a beginner in Python and learning it through Harvard's CS50P. I know a little Java, Spring Boot and React from one earlier project.
- This is a portfolio project. I must be able to explain every file and every design decision in a job interview.

## How to work with me
- Before writing code for any feature, explain the plan in plain words and wait for me to say "go".
- Build one small feature at a time. After each one, stop and explain which files changed, what each one does, and how a request flows from the browser to the database and back.
- Prefer simple, readable code over clever code. Don't add abstractions we don't need yet.
- After each feature, give me one small change to make myself, then review my change.
- Write pytest tests for every business rule, and run them before calling a feature done.
- Never commit secrets. Keep keys and database URLs in a `.env` file that is listed in `.gitignore`.
- Use realistic fake data for demos and seeds. Never put my real bank data in the repo or the deployed app. Real statements live only in `data/private/`, which is git-ignored from the first commit.
- Remind me to commit with git after each working step, with a clear commit message.

## Stack
- Backend: Python 3.11, FastAPI, SQLAlchemy, Alembic migrations, pytest
- Database: SQLite for local development, so my real data stays on my laptop. PostgreSQL on Neon (free tier) for the deployed demo, with fake data only. Keep the code working on both through SQLAlchemy and a `DATABASE_URL` setting, and tell me about anything that behaves differently.
- Frontend: React (Vite) with Recharts for charts
- Auth: JWT
- Deploy: Render (backend), Vercel (frontend), Neon (database)
- This stack overrides any skill's suggestions. For example, use SQLAlchemy, not SQLModel, and deploy to Render, not FastAPI Cloud. If a skill suggests a different tool, mention it and keep this stack unless I say otherwise.

## Data model rules (from day 1)
- Every transaction has a `currency` (INR now, EUR later). Never assume one currency.
- Store money as integers in minor units (paise, cents), never as floats.
- Every transaction has an optional `tax_tag` (for example `study_cost`, `work_equipment`, `travel_to_uni`, `health_insurance`) and an optional receipt file, so the Germany module can use them later without a migration.

## Scope for version 1, built in this order
1. Project skeleton and a `/health` endpoint
2. Users, sign-up and JWT login
3. Transactions: create, list, edit, delete (type income or expense, amount, date, category, note)
4. Bank statement CSV import with validation, row-level error messages and duplicate detection
5. Auto-categorisation rules (for example "SWIGGY" goes to Food delivery), editable by the user
6. Dashboard API: spend by category, monthly trend, income vs expenses, savings rate
7. React dashboard with charts
8. Monthly budgets per category with over-budget alerts
9. Rule-based insights calculated in code (for example "Food delivery is up 38% vs last month")

Not in version 1: tax features, LLM features, savings goals. We add them only after version 1 is live and I can explain it.

## Later: Germany module (build after admission, summer 2027)
The app is a record-keeper for German taxes, not a tax calculator. It does not compute tax owed; filing happens in ELSTER or a tax app.
- EUR accounts, with INR to EUR conversion for transfers from home
- Tag deductible costs during the year, with receipts attached
- Year-end "tax pack": totals per deductible category, plus a receipts export to copy into the tax return
- Yearly limits (basic tax-free allowance, Minijob limit) kept in a config file per tax year, never hard-coded
- Werkstudent hours tracker with a warning near 20 hours per week during the lecture period
