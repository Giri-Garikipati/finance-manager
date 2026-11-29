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
];
