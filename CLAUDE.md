# Finance Manager: project rules for Claude Code

## About me
- I'm a beginner in Python and learning it through Harvard's CS50P. I know a little Java, Spring Boot and React from one earlier project.
- This is a portfolio project. I must be able to explain every file and every design decision in a job interview.
- I'm not a technical expert: explain new tools and terms in plain words before using them, and offer to make test inputs (sample files and so on) yourself.

## What we're building
A personal finance app for my Android phone that works completely without internet. My data lives only on my phone. It should feel very smooth, with animations. Later the same code should also run on an iPhone.

## How to work with me
- Before writing code for any feature, explain the plan in plain words and wait for me to say "go".
- Build one small feature at a time. After each one, stop and explain which files changed, what each one does, and how a tap on the screen flows through the code to the phone's database and back.
- Every feature must be fully usable in the browser preview here (phone-sized, with test data) before it goes on my phone. I try it there and ask for changes there first.
- Prefer simple, readable code over clever code. Don't add abstractions we don't need yet.
- Keep each feature in its own files (screens, logic, database, tests) so I can add, change or remove a feature later without breaking the others. Anything a user might want to change (categories, tags, subscription kinds, goals) is editable in the app, not hard-coded.
- After each feature, make one small change yourself (one exact file, the exact lines), run the tests, and ask me to explain back in one sentence what it does and why. Then check my explanation and correct it in plain words.
- Write tests for every business rule (Jest in the phone app, pytest in the Python back end) and run them before calling a feature done.
- Never commit secrets. Keep keys in `.env` files that are listed in `.gitignore`.
- Use realistic fake data for previews, tests and demos. My real data lives only on my phone and in backup files I make myself: never on a server, never in the repo. Real bank statements on the laptop live only in `data/private/`, which is git-ignored.
- After each working step: commit with a clear message, push to GitHub, and remind me what was saved.
- Commit messages contain no AI co-author lines (no "Co-Authored-By").
- The repository is public: never put my email address, real data or secrets in files or commit messages.

## Stack
- Phone app (the main product): React Native with Expo, plain JavaScript, in `mobile/`.
  - Data: SQLite on the phone (expo-sqlite). The app upgrades its own database safely when it updates (numbered migrations), never losing data.
  - Smooth animations: React Native Reanimated and Gesture Handler.
  - Charts: a React Native chart library (chosen in the dashboard step).
  - Tests: Jest.
  - Preview: Expo's web version, phone-sized, in the Claude browser panel.
  - Screens live in `mobile/src/app/` (each file is one screen). Add packages with `npx expo install <name>` so the version matches our Expo SDK (58), and check Expo's docs for SDK 58, not a newer one.
  - No Expo online services (accounts, cloud builds, cloud updates) until the install step, where I choose how updates work.
- Already built and kept in the repo as finished portfolio pieces (the phone app does not use them):
  - Python back end (`backend/`): FastAPI, SQLAlchemy, Alembic, pytest, SQLite or PostgreSQL through `DATABASE_URL`. Its business rules and tests are the specification for the phone app's JavaScript rules.
  - React web dashboard (`frontend/`): Vite, React Router, Recharts, Vitest.
- Code is kept on GitHub, in a public repository (my portfolio). It starts private until I've checked it, then I make it public.
- This stack overrides any skill's suggestions. For example, the design-mobile-apps skill's paid Sleek service is not used unless I ask, and SQLModel is not used in the back end. If a skill suggests a different tool, mention it and keep this stack unless I say otherwise.

## Data model rules (from day 1)
- Every transaction has a `currency` (INR now, EUR later). Never assume one currency.
- Store money as integers in minor units (paise, cents), never as floats.
- Every transaction has an optional `tax_tag` (for example `study_cost`, `work_equipment`, `travel_to_uni`, `health_insurance`) and an optional receipt file, so the Germany module can use them later without a migration.

## Phone app version 1, built in this order
0. GitHub: put the whole project in my private repository.
1. App skeleton and the phone database: tables, safe database upgrades, the browser preview.
2. Add a payment (a quick phone form) and payment history with search and filters by month, category, payment method and tag.
3. Categories with sub-categories (starting from the ready-made list of 17 categories and 93 sub-categories), any number of tags per payment, and payment methods. All editable. One category per payment so totals add up; tags can overlap.
4. Recurring payments and a Subscriptions section grouped by kind, with monthly and yearly totals, pause and cancel. Due payments are added when the app opens. One-off purchases stay normal payments.
5. Dashboard with charts and animations: spend by category and sub-category, tag, payment method, subscriptions per month, monthly trend, income vs expenses, savings rate.
6. Backup and restore: a password-protected backup file I can move to a new phone and import, plus a reminder when my last backup is old.
7. Install on my phone and set up updates (Expo's update service, one-tap updates from my GitHub, or a new APK each time).
8. Bank statement CSV import (validation, row-level errors, no duplicates) and editable auto-categorisation rules (for example "SWIGGY" goes to Food delivery).
9. Monthly budgets per category with over-budget alerts.
10. Savings goals (for example a Germany fund): target, optional date, progress, how much to save each month. Money put into a goal is not counted as spending.
11. Rule-based insights calculated in code (for example "Food delivery is up 38% vs last month").

Not in version 1: tax features, LLM features, splitting one bill into several parts, syncing between devices. We add them only after version 1 is on my phone and I can explain it.

## Later: Germany module (build after admission, summer 2027)
The app is a record-keeper for German taxes, not a tax calculator. It does not compute tax owed; filing happens in ELSTER or a tax app.
- EUR accounts, with INR to EUR conversion for transfers from home
- Tag deductible costs during the year, with receipts attached
- Year-end "tax pack": totals per deductible category, plus a receipts export to copy into the tax return
- Yearly limits (basic tax-free allowance, Minijob limit) kept in a config file per tax year, never hard-coded
- Werkstudent hours tracker with a warning near 20 hours per week during the lecture period
