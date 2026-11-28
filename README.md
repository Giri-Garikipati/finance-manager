# Finance Manager

A personal finance manager: track income and expenses, import bank statements from CSV, and see a dashboard of where the money goes, with rule-based tips on how to save.

This is a portfolio project, built one small step at a time.

## Stack

- Backend: Python 3.11, FastAPI, SQLAlchemy, Alembic, pytest
- Frontend: React (Vite) with Recharts (from step 7)
- Database: SQLite for local development, PostgreSQL on Neon for the demo (fake data only)

## Run the backend (Windows Command Prompt)

First time only:

```cmd
cd backend
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env
```

Open `.env` and replace `change-me` with a secret from `python -c "import secrets; print(secrets.token_hex(32))"`.

Create or update the database tables (run again whenever a new migration is added):

```cmd
alembic upgrade head
```

Start the server:

```cmd
fastapi dev app\main.py
```

Then open http://127.0.0.1:8000/health or the API docs at http://127.0.0.1:8000/docs.

## Run the tests

```cmd
cd backend
.venv\Scripts\activate
python -m pytest
```

## Roadmap (version 1)

1. [x] Project skeleton and a `/health` endpoint
2. [x] Users, sign-up and JWT login
3. [x] Transactions: create, list, edit, delete
4. [ ] Richer payments: name, merchant, payment method, categories with sub-categories, tags, full history with search and filters
5. [ ] Recurring payments and a Subscriptions section grouped by kind
6. [ ] Bank statement CSV import with validation and duplicate detection
7. [ ] Auto-categorisation rules
8. [ ] Dashboard API: spend by category, tag and payment method, monthly trend, income vs expenses, savings rate
9. [ ] React app with charts and a quick add-payment form
10. [ ] Monthly budgets per category with over-budget alerts
11. [ ] Savings goals
12. [ ] Rule-based insights

## Privacy

Real bank statements live only in `data/private/`, which git ignores. The deployed demo uses fake data only.
