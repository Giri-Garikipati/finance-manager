# Finance Manager

An offline-first personal finance app: record every payment the moment it happens, sort it into categories and tags, keep an eye on subscriptions, import bank statements, and see where the money goes. I'm building it as a portfolio project while preparing to study in Germany.

![The web dashboard showing a month's spending, earnings, savings rate and charts](docs/screenshots/web-dashboard.jpg)

*The web dashboard, with made-up example data.*

## Status

| Part | What it is | Status |
|---|---|---|
| `backend/` | Python API: FastAPI, SQLAlchemy, Alembic | Finished, 196 tests |
| `frontend/` | React web dashboard: Vite, React Router, Recharts | Login and dashboard finished, 15 tests |
| `mobile/` | Phone app: React Native with Expo, data in SQLite on the phone, works without internet | In progress, see the roadmap |

## Why I'm building it

I'm a student in India planning to move to Germany for university in 2027. I want to know where my money actually goes, notice subscriptions I've forgotten about, and save more before the move. Later, in Germany, the same app should keep my tax-deductible costs and receipts organised for the yearly tax return.

## What the back end can do

- **Accounts** with sign-up and JWT login; passwords stored as Argon2 hashes.
- **Payments** with a name, amount, currency, date, merchant, payment method (cash, UPI, cards, net banking and more) and notes.
- **Categories:** every account starts with 17 categories and 93 sub-categories (Food & dining › Street food, Subscriptions › Video streaming, Moving to Germany › Visa fees...). All of them can be renamed, added or deleted.
- **Tags:** any number per payment ("friends", "goa-trip", "need"), renamed or deleted in one place.
- **History** with search and filters by date range, category (including its sub-categories), payment method, tag and money in or out.
- **Recurring payments** that add themselves when due, with pause, resume and cancel, and a subscriptions summary grouped by kind (video streaming, music, cloud storage...).
- **Bank statement import** from CSV: a preview first, a plain error message for every bad line, and importing the same file twice adds nothing.
- **Auto-categorisation rules** such as "SWIGGY" → Food delivery. The longest match wins ("SWIGGY INSTAMART" beats "SWIGGY"), and a rule never overwrites a category you chose yourself.
- **Dashboard numbers:** earned, spent, saved, savings rate, spending by category, tag and payment method, and a monthly trend, always per currency.

## How it fits together

```mermaid
flowchart LR
    W["React web dashboard"] -- "JSON over HTTP" --> A["FastAPI back end"]
    A -- "SQLAlchemy" --> D[("SQLite or PostgreSQL")]
    P["Phone app (React Native)"] -- "same rules, offline" --> S[("SQLite on the phone")]
```

The back end was built first and its rules and tests are the specification for the phone app, which runs the same rules on the phone so it works without internet. Your data never leaves your phone.

## Design decisions

- **Money is stored as whole paise or cents, never as decimals.** Computers can't store most decimal numbers exactly (`0.1 + 0.2` gives `0.30000000000000004`), so ₹249.50 is saved as `24950`. Percentages are worked out with whole numbers too.
- **Every payment has a currency,** and totals are never added across currencies, so rupees and euros stay apart.
- **Importing is safe to repeat.** Each statement line gets a fingerprint (date, amount, reference, and which identical line it is), and a database rule refuses the same fingerprint twice, even if two uploads happen at once.
- **Subscriptions catch up instead of running on a timer.** When you open your payments, any subscription payments that came due are added first. There's no background job to run or watch, and tests can pretend "today" is any date.
- **Payments point to a category by its id, not its name,** so renaming "Food delivery" changes every payment in it at once, and deleting a category makes its payments "Uncategorised" instead of deleting them.
- **The same code runs on SQLite and PostgreSQL.** Months are grouped with SQLAlchemy's `extract()`, which writes the right SQL for each database. `SUM` results are converted to `int`, because PostgreSQL returns them as decimals. Foreign keys are switched on for SQLite, which ignores them by default.
- **Database changes are migrations.** Each change to the tables is a numbered Alembic script, tested up, down and up again on a copy before it touches real data.
- **Ready for German taxes.** Every payment already has optional `tax_tag` and receipt fields, so the Germany module won't need to change existing data.

## Tech stack

- **Back end:** Python 3.11, FastAPI, SQLAlchemy 2, Alembic, Pydantic, PyJWT, pwdlib (Argon2), pytest
- **Web dashboard:** React 19, React Router, Recharts, Vite, Vitest
- **Phone app (in progress):** React Native, Expo, SQLite (expo-sqlite), Reanimated, Jest

## Run it on your computer (Windows)

### Back end

First time only, in Command Prompt:

```cmd
cd backend
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env
```

Open `.env` and replace `change-me` with a secret from `python -c "import secrets; print(secrets.token_hex(32))"`. Then create the database tables (run this again whenever a new migration is added):

```cmd
alembic upgrade head
```

Start the server, then open http://127.0.0.1:8000/docs to try every endpoint:

```cmd
fastapi dev app\main.py
```

### Web dashboard

Needs Node.js (LTS) and the back end running:

```cmd
cd frontend
copy .env.example .env
npm install
npm run dev
```

Then open http://localhost:5173.

### Tests

```cmd
cd backend && .venv\Scripts\activate && python -m pytest
```

```cmd
cd frontend && npm test
```

## Phone app roadmap

1. [ ] App skeleton, phone database with safe upgrades, browser preview
2. [ ] Add a payment, payment history with search and filters
3. [ ] Categories with sub-categories, tags, payment methods
4. [ ] Recurring payments and subscriptions
5. [ ] Dashboard with charts and animations
6. [ ] Backup and restore (password-protected file, for moving to a new phone)
7. [ ] Install on the phone, with easy updates
8. [ ] Bank statement import and auto-categorisation rules
9. [ ] Monthly budgets
10. [ ] Savings goals
11. [ ] Rule-based tips ("Food delivery is up 38% vs last month")

Later: a Germany module for tracking tax-deductible costs and receipts during the year.

## Privacy

- Real payments live only on the phone and in backup files the owner makes. Never on a server, never in this repository.
- Real bank statements on a laptop stay in `data/private/`, which git ignores, as are `.env` files and local databases.
- All data in tests, screenshots and demos is made up.

## How this was built

I built this project with Claude Code, an AI coding assistant, as a pair programmer. I decided what to build and how it should behave, made the design decisions, reviewed every step, and can walk through and explain any part of the code. The working rules I gave it are in [CLAUDE.md](CLAUDE.md).
