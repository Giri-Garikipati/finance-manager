import { addStarterCategories } from "../categories/starterCategories";
import { addStarterMethods } from "../methods/starterMethods";
import { addStarterRules } from "../rules/starterRules";

// Every change ever made to the phone's database, in order.
//
// The database remembers the number of the last change it applied (SQLite's "user_version").
// When the app starts, it applies only the changes with a higher number. So:
//   - never edit or remove a change once it has been on a phone;
//   - to change the database, add a new entry with the next number.
// Later steps add their tables and columns here (categories in step 3, and so on).

export const MIGRATIONS = [
  {
    version: 1,
    description: "Create the payments table",
    sql: `
      CREATE TABLE payments (
        id             INTEGER PRIMARY KEY AUTOINCREMENT,
        type           TEXT    NOT NULL CHECK (type IN ('income', 'expense')),
        name           TEXT    NOT NULL CHECK (length(trim(name)) > 0),
        -- Money in whole paise or cents, never decimals (12.5 is refused). "type" says
        -- whether it came in or went out, so the amount itself is always above 0.
        amount_minor   INTEGER NOT NULL CHECK (typeof(amount_minor) = 'integer' AND amount_minor > 0),
        -- Every payment has a currency: "INR" now, "EUR" later. Never assumed.
        currency       TEXT    NOT NULL CHECK (length(currency) = 3),
        -- A real date written like "2026-11-27", so dates sort correctly as text.
        -- SQLite's date() rewrites it in that form; if the result differs (30 Feb,
        -- "27/11/2026"), it wasn't a real date in the right form.
        payment_date   TEXT    NOT NULL CHECK (date(payment_date) IS payment_date),
        note           TEXT,
        -- For the Germany module later. They exist now so that module needs no change here.
        tax_tag        TEXT,
        receipt_path   TEXT,
        created_at     TEXT    NOT NULL DEFAULT (datetime('now')),  -- UTC
        updated_at     TEXT    NOT NULL DEFAULT (datetime('now'))
      );
      CREATE INDEX payments_by_date ON payments (payment_date);
    `,
  },
  {
    version: 2,
    description: "Categories and sub-categories, and a category on each payment",
    sql: `
      CREATE TABLE categories (
        id         INTEGER PRIMARY KEY AUTOINCREMENT,
        -- Empty for a main category; for a sub-category, the id of its main category.
        -- The database refuses to delete a main category that still has sub-categories.
        parent_id  INTEGER REFERENCES categories (id),
        name       TEXT    NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 50),
        type       TEXT    NOT NULL CHECK (type IN ('income', 'expense'))
      );
      CREATE INDEX categories_by_parent ON categories (parent_id);

      -- Existing payments get an empty category: "Uncategorised". If a category is deleted,
      -- the database empties this field (SET NULL) instead of deleting the payments.
      ALTER TABLE payments ADD COLUMN category_id INTEGER REFERENCES categories (id) ON DELETE SET NULL;
      CREATE INDEX payments_by_category ON payments (category_id);
    `,
    run: addStarterCategories, // the 17 + 93 starter categories
  },
  {
    version: 3,
    description: "Payment methods, and a method on each payment",
    sql: `
      CREATE TABLE payment_methods (
        id    INTEGER PRIMARY KEY AUTOINCREMENT,
        -- COLLATE NOCASE: "upi" and "UPI" count as the same name, so it can't be added twice.
        name  TEXT    NOT NULL UNIQUE COLLATE NOCASE CHECK (length(trim(name)) BETWEEN 1 AND 30)
      );

      -- Existing payments get no method. If a method is deleted, its payments are kept
      -- and simply have no method any more (SET NULL).
      ALTER TABLE payments ADD COLUMN payment_method_id INTEGER REFERENCES payment_methods (id) ON DELETE SET NULL;
      CREATE INDEX payments_by_method ON payments (payment_method_id);
    `,
    run: addStarterMethods, // Cash, UPI, Debit card...
  },
  {
    version: 4,
    description: "Tags, any number per payment",
    sql: `
      CREATE TABLE tags (
        id    INTEGER PRIMARY KEY AUTOINCREMENT,
        -- Always saved in lowercase, like "friends", so "Friends" can't become a second tag.
        name  TEXT    NOT NULL UNIQUE CHECK (name = lower(name) AND length(trim(name)) BETWEEN 1 AND 30)
      );

      -- The link table: one row for each "this payment has this tag". A payment can have
      -- many tags and a tag many payments, which one column on payments couldn't hold.
      -- Deleting a payment or a tag deletes its link rows too (ON DELETE CASCADE).
      CREATE TABLE payment_tags (
        payment_id  INTEGER NOT NULL REFERENCES payments (id) ON DELETE CASCADE,
        tag_id      INTEGER NOT NULL REFERENCES tags (id) ON DELETE CASCADE,
        PRIMARY KEY (payment_id, tag_id)
      );
      CREATE INDEX payment_tags_by_tag ON payment_tags (tag_id);
    `,
  },
  {
    version: 5,
    description: "Recurring payments (subscriptions, rent, pocket money...)",
    sql: `
      -- A template, like "Netflix, Rs 199, every month from 5 Nov". The app adds a normal
      -- payment from it each time one is due.
      CREATE TABLE recurring_payments (
        id                 INTEGER PRIMARY KEY AUTOINCREMENT,
        -- What each added payment will look like:
        type               TEXT    NOT NULL CHECK (type IN ('income', 'expense')),
        name               TEXT    NOT NULL CHECK (length(trim(name)) > 0),
        amount_minor       INTEGER NOT NULL CHECK (typeof(amount_minor) = 'integer' AND amount_minor > 0),
        currency           TEXT    NOT NULL CHECK (length(currency) = 3),
        category_id        INTEGER REFERENCES categories (id) ON DELETE SET NULL,
        payment_method_id  INTEGER REFERENCES payment_methods (id) ON DELETE SET NULL,
        note               TEXT,
        -- The schedule. The start date's day ("anchor day") keeps monthly payments on the
        -- 31st where the month has one.
        frequency          TEXT    NOT NULL CHECK (frequency IN ('weekly', 'monthly', 'yearly')),
        start_date         TEXT    NOT NULL CHECK (date(start_date) IS start_date),
        end_date           TEXT    CHECK (end_date IS NULL OR (date(end_date) IS end_date AND end_date >= start_date)),
        -- The next payment to add. Moving it forward each time a payment is added is what
        -- stops the same payment from being added twice.
        next_due_date      TEXT    NOT NULL CHECK (date(next_due_date) IS next_due_date),
        status             TEXT    NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'cancelled')),
        created_at         TEXT    NOT NULL DEFAULT (datetime('now'))
      );

      -- Which recurring payment added a payment (empty for one-off payments). If the
      -- recurring payment is deleted, its payments are kept and this is emptied.
      ALTER TABLE payments ADD COLUMN recurring_payment_id INTEGER REFERENCES recurring_payments (id) ON DELETE SET NULL;
      -- A second safety net: one recurring payment can add only one payment per date.
      -- (Empty values never clash, so one-off payments aren't affected.)
      CREATE UNIQUE INDEX payments_one_per_due_date ON payments (recurring_payment_id, payment_date);
    `,
  },
  {
    version: 6,
    description: "Settings you can change, like how much to keep aside each month",
    sql: `
      -- One row per setting: a name (key) and its value, saved as text.
      -- For example key "keep_aside:INR", value "300000" (Rs 3,000 in paise).
      CREATE TABLE settings (
        key    TEXT PRIMARY KEY,
        value  TEXT NOT NULL
      );
    `,
  },
  {
    version: 7,
    description: "An import fingerprint on payments from bank statements",
    sql: `
      -- Payments imported from a bank statement get a fingerprint made from the row's date,
      -- money in or out, amount and description (like "2026-11-28|expense|34800|swiggy|1").
      -- Importing the same row again makes the same fingerprint, and this UNIQUE index
      -- refuses it, so a statement imported twice never doubles your payments.
      -- Payments you type in have none (empty), and empty values never clash.
      ALTER TABLE payments ADD COLUMN import_key TEXT;
      CREATE UNIQUE INDEX payments_one_per_import_key ON payments (import_key);
    `,
  },
  {
    version: 8,
    description: "A time on each payment (optional)",
    sql: `
      -- The time of day, written "14:05" (24-hour, so times sort correctly as text). Empty
      -- for payments saved before this change and for ones repeating payments add.
      -- SQLite's time() rewrites a real time as "14:05:00"; if that doesn't match, it wasn't
      -- a real time in the right form ("25:00", "9:5"), so it's refused.
      ALTER TABLE payments ADD COLUMN payment_time TEXT
        CHECK (payment_time IS NULL OR (length(payment_time) = 5 AND time(payment_time) IS payment_time || ':00'));
    `,
  },
  {
    version: 9,
    description: "Sorting rules for imported payments",
    sql: `
      -- "If a payment's description contains this word, give it this category, payment method
      -- and name." The word is unique, ignoring capital letters. If its category or method is
      -- deleted, the rule just forgets it (SET NULL).
      CREATE TABLE sorting_rules (
        id                 INTEGER PRIMARY KEY AUTOINCREMENT,
        keyword            TEXT    NOT NULL UNIQUE COLLATE NOCASE CHECK (length(trim(keyword)) BETWEEN 2 AND 40),
        category_id        INTEGER REFERENCES categories (id) ON DELETE SET NULL,
        payment_method_id  INTEGER REFERENCES payment_methods (id) ON DELETE SET NULL,
        label              TEXT    CHECK (label IS NULL OR length(trim(label)) BETWEEN 1 AND 100)
      );
    `,
    run: addStarterRules, // about 60 common Indian names (Swiggy, Uber, UPI...)
  },
  {
    version: 10,
    description: "Payments for other people (paid back later), and what you really have",
    sql: `
      -- People you pay for and who pay you back, like Mom or a flatmate.
      CREATE TABLE people (
        id    INTEGER PRIMARY KEY AUTOINCREMENT,
        name  TEXT    NOT NULL UNIQUE COLLATE NOCASE CHECK (length(trim(name)) BETWEEN 1 AND 30)
      );

      -- Money between you and someone else. On an expense: you paid for them, and they'll
      -- pay you back. On an income: they paid you back. Neither is your own spending or
      -- income, so totals, charts and Safe to spend leave these out.
      -- No ON DELETE: the database refuses to delete a person who still has payments, so
      -- their payments can never quietly turn into your own spending.
      ALTER TABLE payments ADD COLUMN person_id INTEGER REFERENCES people (id);
      CREATE INDEX payments_by_person ON payments (person_id);

      -- For an expense paid for someone: the first day to remind you they owe you (then
      -- every few days until they've paid). Empty: no reminder.
      ALTER TABLE payments ADD COLUMN remind_on TEXT CHECK (remind_on IS NULL OR date(remind_on) IS remind_on);

      -- "Your money": what you told the app you really had (bank, cash and wallets) and
      -- when. Everything else is worked out from these and your payments, so changing an
      -- old payment later still gives the right totals.
      CREATE TABLE balance_checks (
        id            INTEGER PRIMARY KEY AUTOINCREMENT,
        currency      TEXT    NOT NULL CHECK (length(currency) = 3),
        -- Whole paise, like payments. It can be below 0 (an overdrawn account).
        amount_minor  INTEGER NOT NULL CHECK (typeof(amount_minor) = 'integer'),
        check_date    TEXT    NOT NULL CHECK (date(check_date) IS check_date),
        check_time    TEXT    NOT NULL CHECK (length(check_time) = 5 AND time(check_time) IS check_time || ':00'),
        created_at    TEXT    NOT NULL DEFAULT (datetime('now'))
      );
    `,
  },
];
