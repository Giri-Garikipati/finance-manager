# Finance Manager

An offline personal finance app for Android: record every payment the moment it happens, sort it into categories and tags, keep an eye on subscriptions, import bank statements, and see where the money goes. Everything stays on the phone. I'm building it as a portfolio project while preparing to study in Germany.

<p>
  <img src="docs/screenshots/phone-home.jpg" width="260" alt="The phone app's Home screen: Safe to spend today, with a coloured bar and the sum behind it">
  <img src="docs/screenshots/phone-charts.jpg" width="260" alt="The phone app's charts: a month's spending, earnings, savings and a donut of spending by category">
</p>

*The phone app, with made-up example data.*

**Want to try it?** Follow the [step-by-step guide](docs/user-guide.md): installing, your first five minutes, everyday use, importing a bank statement and backing up.

## Status

| Part | What it is | Status |
|---|---|---|
| `mobile/` | Phone app: React Native with Expo, data in SQLite on the phone, no internet | **Version 1.0.1, in daily use on my phone.** 662 tests. Steps 1–8 of 11 done |
| `backend/` | Python API: FastAPI, SQLAlchemy, Alembic | Finished, 196 tests |
| `frontend/` | React web dashboard: Vite, React Router, Recharts | Login and dashboard finished, 15 tests |

## Why I'm building it

I'm a student in India planning to move to Germany for university in 2027. I want to know where my money actually goes, notice subscriptions I've forgotten about, and save more before the move. Later, in Germany, the same app should keep my tax-deductible costs and receipts organised for the yearly tax return.

## Install the phone app (Android)

1. On the phone, open the [latest release](https://github.com/Giri-Garikipati/finance-manager/releases/latest) and download `finance-manager-<version>.apk`.
2. Open it and allow installing from the browser when Android asks.

A newer version installs over the old one and keeps all its data, because every version is signed with the same key. The [step-by-step guide](docs/user-guide.md) walks through it, with a QR code to scan. Releases are built, checked and published by GitHub: see [docs/releasing.md](docs/releasing.md).

## What the phone app does

- **Payments** with an amount, name, category, payment method, tags, date and time ("Now" unless you pick one) and a note. **History** with search and filters by month, category, payment method and tag.
- **Categories:** 17 categories and 93 sub-categories to start with (Food & dining › Street food, Subscriptions › Video streaming, Moving to Germany › Visa fees...). Categories, payment methods and tags can all be added, renamed or deleted.
- **Repeating payments and subscriptions** (weekly, monthly, yearly): added when they come due, with pause, resume and cancel, and monthly and yearly totals. **Notifications** on the day each one is due ("Netflix: ₹199 today", "Salary: +₹15,000 today"), with the amounts optionally hidden.
- **Paid for someone else:** groceries or medicines bought for Mom, who pays you back later. They aren't counted as your spending, Home shows who owes you what, and a reminder comes every 3 days with a **Received the money** button that records the payback (all of it or part).
- **Home dashboard**, kept short so it reads at a glance:
  - **Safe to spend today:** what's left of the month (from a monthly budget you set, or your income, optionally plus last month's leftover), split over the days left. **How it's worked out** shows a coloured bar and the sum behind it.
  - Money in, out and saved, with the share of income kept.
  - One line each for **Your money**, **Owed to you** and **Subscriptions**; tap one for its own screen.
    - **Your money:** all the money you have now, with each month's leftover carried into the next. You type what you have once; **Correct it** fixes any drift later, shown as "Unrecorded". Month by month: start + in − out = left.
  - Spending by category (open a category to see its sub-categories).
  - **More charts:** the last six months, subscriptions per month, and spending by tag and payment method.
- **Picking a month or a date:** tap the month to pick from the 12 months of a year (only months with payments, never an empty future), and tap a payment's date for a calendar with Today and Yesterday.
- **Bank statement import (CSV)**, made for Indian bank statements:
  - It reads dates like `29/11/26` or `29-Nov-2026`, amounts like `1,24,950.50`, and money out as a Withdrawal column, a minus sign or Dr/Cr.
  - It remembers which column is which.
  - You check every row before anything is saved. Rows imported before are skipped, rows that look like a payment you already entered are flagged, and rows it can't read are listed with the reason.
- **Sorting rules:** about 60 starter rules ("SWIGGY" → Food delivery, shown as "Swiggy"; "UPI" → paid by UPI). It learns new rules while you review an import, all rules can be edited, and it can sort the payments that have no category yet.
- **Backups:** one password-locked file with everything, to keep a copy or move to a new phone, and a reminder on Home when the last one is old.
- **Light and dark mode**, following the phone or chosen in Settings.

## How it fits together

```mermaid
flowchart LR
    W["React web dashboard"] -- "JSON over HTTP" --> A["FastAPI back end"]
    A -- "SQLAlchemy" --> D[("SQLite or PostgreSQL")]
    P["Phone app (React Native)"] -- "same rules, offline" --> S[("SQLite on the phone")]
    G["GitHub Actions"] -- "tested, signed APK" --> R["GitHub Releases"]
    R -- "install or update" --> P
```

The back end was built first, and its rules and tests are the specification for the phone app. The phone app runs the same rules on the phone, with no server, so it works without the internet and the data never leaves the phone.

## Design decisions

**Phone app**

- **No internet at all.** Android blocks the app from the internet (the `INTERNET` permission is removed), and every release build checks the finished APK's permissions against a short allow-list (only notifications). If anything else appears, nothing is released. Android's automatic backup to Google is switched off too.
- **Safe database upgrades.** The phone's database has 10 numbered changes. Each runs in a transaction together with its version number, so it's applied completely or not at all. There are tests for upgrading from every older version, and a database from a newer app version is refused instead of being touched.
- **Password-locked backups.** The password becomes a key with scrypt (slow on purpose, so guessing passwords takes too long), and AES-256-GCM locks the data. GCM also seals the file: one changed character, even in the readable date, and it won't open. A restore replaces everything in one transaction, and a sample backup from version 1 is opened by the tests, so old backups keep working.
- **Imports are safe to repeat.** Each statement row gets a fingerprint (date, money in or out, amount, description, and which identical row it is), and a database rule refuses the same fingerprint twice.
- **Sorting rules match whole words, and the longest wins:** "OLA" matches "UPI/OLA/Ride" but not "COCA COLA", and "SWIGGY INSTAMART" beats "SWIGGY". Category, payment method and name are each worked out on their own.
- **Releases can always update the installed app.** GitHub builds the APK from a version tag, the tag must match the version in `app.json`, and the build checks the APK is signed with the release key's fingerprint. A different key would make phones refuse the update.
- **Money for someone else is one column, not a second kind of payment.** A payment with a person is either money you paid for them (out) or money they paid back (in). What they owe is the first minus the second, and paybacks pay off the oldest payments first, so one payback can cover several payments or part of one. Every spending total leaves these payments out.
- **"Your money" saves only what you told it.** Each "I have ₹23,400 now" is kept with its date and time; the month-by-month totals are worked out from those and the payments every time. So changing an old payment later still gives the right totals, and a correction shows exactly how much went unrecorded.
- **Notifications are booked on the phone.** The app books the next 60 days of due dates with the phone's own alarms, and books them again whenever it opens or a repeating payment changes. No push server is involved.
- **Two colour palettes with the same names.** Every screen builds its styles from the palette in use, and a test checks every text colour against its background (WCAG contrast) in both.

**Both apps**

- **Money is stored as whole paise or cents, never as decimals.** Computers can't store most decimal numbers exactly (`0.1 + 0.2` gives `0.30000000000000004`), so ₹249.50 is saved as `24950`. Percentages are worked out with whole numbers too.
- **Every payment has a currency,** and totals are never added across currencies, so rupees and euros stay apart.
- **Repeating payments catch up instead of running on a timer.** When the app opens, any payments that came due are added first. There's no background job to run or watch, and tests can pretend "today" is any date.
- **Payments point to a category by its id, not its name,** so renaming "Food delivery" changes every payment in it at once, and deleting a category makes its payments "Uncategorised" instead of deleting them.
- **Ready for German taxes.** Every payment already has optional `tax_tag` and receipt fields, so the Germany module won't need to change existing data.

**Back end**

- **The same code runs on SQLite and PostgreSQL.** Months are grouped with SQLAlchemy's `extract()`, which writes the right SQL for each database. `SUM` results are converted to `int`, because PostgreSQL returns them as decimals. Foreign keys are switched on for SQLite, which ignores them by default.
- **Database changes are migrations.** Each change to the tables is a numbered Alembic script, tested up, down and up again on a copy before it touches real data.

## Tech stack

- **Phone app:** React Native, Expo SDK 58 (expo-router, expo-sqlite, expo-notifications), Reanimated, react-native-gifted-charts, @noble/hashes and @noble/ciphers (scrypt, AES-GCM), Jest, GitHub Actions
- **Back end:** Python 3.11, FastAPI, SQLAlchemy 2, Alembic, Pydantic, PyJWT, pwdlib (Argon2), pytest
- **Web dashboard:** React 19, React Router, Recharts, Vite, Vitest

## Run it on your computer (Windows)

### Phone app, in the browser

Needs Node.js. The browser version shows the same screens, phone-sized, for trying things out.

```cmd
cd mobile
npm install
npx expo start --web
```

In Settings → Test data (shown only in this preview), **Load sample payments** adds made-up payments to explore.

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

![The web dashboard showing a month's spending, earnings, savings rate and charts](docs/screenshots/web-dashboard.jpg)

*The web dashboard, with made-up example data.*

### Tests

```cmd
cd mobile && npx jest
```

```cmd
cd backend && .venv\Scripts\activate && python -m pytest
```

```cmd
cd frontend && npm test
```

## Phone app roadmap

1. [x] App skeleton, phone database with safe upgrades, browser preview
2. [x] Add a payment, payment history with search and filters
3. [x] Categories with sub-categories, tags, payment methods
4. [x] Recurring payments and subscriptions
5. [x] Dashboard with charts and animations
6. [x] Backup and restore (password-locked file, for moving to a new phone) and an old-backup reminder
7. [x] Install on the phone, with easy updates (signed APKs built by GitHub on each version tag)
8. [x] Bank statement import (CSV) and editable sorting rules
9. [ ] Monthly budgets per category, with over-budget alerts
10. [ ] Savings goals
11. [ ] Rule-based tips ("Food delivery is up 38% vs last month")

Added along the way: Safe to spend today (with an optional monthly budget), payment times, dark mode, notifications for repeating payments, payments for someone else (with payback reminders), Your money (carried over from month to month), and a calmer Home with a month picker and a calendar for dates.

Later: a Germany module for tracking tax-deductible costs and receipts during the year.

## Privacy

- Real payments live only on the phone and in password-locked backup files the owner makes. Never on a server, never in this repository.
- The phone app has no internet access (checked on every release), and Android's automatic backup to Google is off.
- The release signing key is never in the repository: GitHub's encrypted Secrets hold it for builds.
- Real bank statements on a laptop stay in `data/private/`, which git ignores, as are `.env` files and local databases.
- All data in tests, screenshots and demos is made up.
