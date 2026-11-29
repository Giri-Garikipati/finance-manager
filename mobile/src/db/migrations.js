import { addStarterCategories } from "../categories/starterCategories";
import { addStarterMethods } from "../methods/starterMethods";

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
];
