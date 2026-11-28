# Finance Manager

A personal finance app for Android (and later iPhone) that works completely offline: record every payment the moment you make it, sort it into categories and tags, track subscriptions, import bank statements, and see where the money goes. Your data stays on your phone.

This is a portfolio project, built one small step at a time.

## What's in this repository

| Folder | What it is | Status |
|---|---|---|
| `mobile/` | The phone app: React Native with Expo, data in SQLite on the phone | Being built (see the roadmap) |
| `backend/` | A Python API with the same business rules: FastAPI, SQLAlchemy, Alembic, 196 pytest tests | Finished, kept as a portfolio piece |
| `frontend/` | A React web dashboard for that API: Vite, React Router, Recharts | Login and dashboard finished, kept as a portfolio piece |
| `CLAUDE.md` | The rules Claude Code follows when working on this project | |

## Phone app roadmap (version 1)

0. [ ] Project on GitHub
1. [ ] App skeleton, phone database with safe upgrades, browser preview
2. [ ] Add a payment, payment history with search and filters
3. [ ] Categories with sub-categories, tags, payment methods
4. [ ] Recurring payments and subscriptions
5. [ ] Dashboard with charts and animations
6. [ ] Backup and restore (password-protected file)
7. [ ] Install on the phone, with easy updates
8. [ ] Bank statement import and auto-categorisation rules
9. [ ] Monthly budgets
10. [ ] Savings goals
11. [ ] Rule-based insights

## The Python back end (finished)

Built first, in 9 steps: health check, sign-up and JWT login, transactions, categories and tags, recurring payments, CSV import, auto-categorisation rules, dashboard API, CORS for the web app. Its rules and tests are the specification for the phone app.

First time only (Windows Command Prompt):

```cmd
cd backend
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env
```

Open `.env` and replace `change-me` with a secret from `python -c "import secrets; print(secrets.token_hex(32))"`. Then create the database tables (run again whenever a new migration is added):

```cmd
alembic upgrade head
```

Start the server, then open http://127.0.0.1:8000/docs:

```cmd
fastapi dev app\main.py
```

Run the tests:

```cmd
python -m pytest
```

## The React web dashboard (finished)

Needs Node.js (LTS) and the back end running.

```cmd
cd frontend
copy .env.example .env
npm install
npm run dev
```

Then open http://localhost:5173. Run the tests with `npm test`.

## Privacy

- Real payments live only on the phone and in backup files you make yourself, never on a server and never in this repository.
- Real bank statements on a laptop live only in `data/private/`, which git ignores, as are `.env` files and local databases.
- All data in tests, previews and demos is made up.
