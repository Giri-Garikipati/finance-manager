# Finance Manager: project rules for Claude Code

## About me
- I'm a beginner in Python and learning it through Harvard's CS50P. I know a little Java, Spring Boot and React from one earlier project.
- This is a portfolio project. I must be able to explain every file and every design decision in a job interview.

## How to work with me
- Before writing code for any feature, explain the plan in plain words and wait for me to say "go".
- Build one small feature at a time. After each one, stop and explain which files changed, what each one does, and how a request flows from the browser to the database and back.
- Prefer simple, readable code over clever code. Don't add abstractions we don't need yet.
- Keep each feature in its own files (model, schemas, router, tests, migration) so I can add, change or remove a feature later without breaking the others. Anything a user might want to change (categories, tags, subscription kinds, goals) is editable in the app, not hard-coded.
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
4. Richer payments: a name, merchant, payment method (cash, UPI, debit card, credit card, net banking, bank transfer, wallet, pay later or EMI), my own editable categories with sub-categories (starting from a large ready-made list of about 17 categories and 90 sub-categories, including Subscriptions and Moving to Germany), and any number of free tags per payment. One category per payment so totals add up; tags can overlap. Full payment history with search and filters by month, category, payment method and tag.
5. Recurring payments and a separate Subscriptions section: repeat weekly, monthly or yearly, added automatically when due, with pause and cancel. Subscriptions are grouped by kind (their sub-category, for example video streaming, music, cloud storage, mobile plan, fitness), with monthly and yearly totals. One-off purchases (for example a single month of JioHotstar) stay normal payments.
6. Bank statement CSV import with validation, row-level error messages and duplicate detection
7. Auto-categorisation rules (for example "SWIGGY" goes to Food delivery), editable by the user; rules can also set the merchant and tags
8. Dashboard API: spend by category and sub-category, tag, payment method, subscriptions per month, monthly trend, income vs expenses, savings rate
9. React app with charts, and a quick phone-friendly form to add a payment the moment I make it
10. Monthly budgets per category with over-budget alerts
11. Savings goals (for example a Germany fund): a target amount and optional date, money added to a goal over time, progress, and how much to save each month to reach it. Money put into a goal is not counted as spending.
12. Rule-based insights calculated in code (for example "Food delivery is up 38% vs last month", or "At this rate the Germany fund is reached in May 2027")

Not in version 1: tax features, LLM features, splitting one bill into several parts. We add them only after version 1 is live and I can explain it.

## Later: Germany module (build after admission, summer 2027)
The app is a record-keeper for German taxes, not a tax calculator. It does not compute tax owed; filing happens in ELSTER or a tax app.
- EUR accounts, with INR to EUR conversion for transfers from home
- Tag deductible costs during the year, with receipts attached
- Year-end "tax pack": totals per deductible category, plus a receipts export to copy into the tax return
- Yearly limits (basic tax-free allowance, Minijob limit) kept in a config file per tax year, never hard-coded
- Werkstudent hours tracker with a warning near 20 hours per week during the lecture period
