// What importing a statement asks and tells the database: the columns you matched before,
// which rows are new, and saving them.
import { addDays, daysBetween } from "../dates";
import { NAME_MAX } from "./readStatement";

const columnsKey = (signature) => `statement_columns:${signature}`;

/** The columns you matched last time for a file with these column names, or null. */
export async function getRememberedColumns(db, signature) {
  const row = await db.getFirstAsync("SELECT value FROM settings WHERE key = ?", [columnsKey(signature)]);
  if (!row) return null;
  try {
    const columns = JSON.parse(row.value);
    return columns && typeof columns === "object" ? columns : null;
  } catch {
    return null; // damaged: you match the columns again
  }
}

/** Remembers your column matching for files with these column names. */
export async function rememberColumns(db, signature, columns) {
  await db.runAsync(
    `INSERT INTO settings (key, value) VALUES (?, ?)
     ON CONFLICT (key) DO UPDATE SET value = excluded.value`,
    [columnsKey(signature), JSON.stringify(columns)]
  );
}

/**
 * Sorts a statement's payments (from readPayments) for the review screen:
 *   fresh:   new; ticked to import
 *   maybe:   look like a payment already on the phone that wasn't imported (typed in by
 *            hand, or added by a repeating payment): same money in or out, same amount,
 *            at most a day apart. Not ticked. `match` names that payment.
 *   already: imported before (the same fingerprint is on the phone); skipped
 * Each payment on the phone matches at most one row, the closest in date.
 */
export async function sortForReview(db, payments, currency) {
  const existing = new Set();
  const keys = payments.map((payment) => payment.key);
  for (let i = 0; i < keys.length; i += 500) {
    // Asked 500 at a time: SQLite takes only so many ? values in one question.
    const chunk = keys.slice(i, i + 500);
    const rows = await db.getAllAsync(
      `SELECT import_key FROM payments WHERE import_key IN (${chunk.map(() => "?").join(", ")})`,
      chunk
    );
    for (const row of rows) existing.add(row.import_key);
  }
  const already = payments.filter((payment) => existing.has(payment.key));
  const notYet = payments.filter((payment) => !existing.has(payment.key));
  if (notYet.length === 0) return { fresh: [], maybe: [], already };

  const dates = notYet.map((payment) => payment.date).sort();
  const onPhone = await db.getAllAsync(
    `SELECT id, name, type, amount_minor, payment_date FROM payments
     WHERE import_key IS NULL AND currency = ? AND payment_date BETWEEN ? AND ?
     ORDER BY payment_date, id`,
    [currency, addDays(dates[0], -1), addDays(dates[dates.length - 1], 1)]
  );
  const used = new Set();
  const fresh = [];
  const maybe = [];
  for (const payment of notYet) {
    const candidates = onPhone.filter(
      (row) =>
        !used.has(row.id) &&
        row.type === payment.type &&
        row.amount_minor === payment.amount &&
        Math.abs(daysBetween(row.payment_date, payment.date)) <= 1
    );
    candidates.sort(
      (a, b) => Math.abs(daysBetween(a.payment_date, payment.date)) - Math.abs(daysBetween(b.payment_date, payment.date))
    );
    if (candidates.length > 0) {
      used.add(candidates[0].id);
      maybe.push({ ...payment, match: { name: candidates[0].name, date: candidates[0].payment_date } });
    } else {
      fresh.push(payment);
    }
  }
  return { fresh, maybe, already };
}

/**
 * Saves the ticked payments, all or nothing (one transaction). A payment whose fingerprint
 * is already on the phone is skipped by the database (ON CONFLICT ... DO NOTHING), so
 * tapping Import twice can't double anything. Returns how many were added.
 * Each payment's category, method, name and note come from the sorting rules (applyRules)
 * and your choices on the review screen; without them, it's saved Uncategorised with the
 * bank's description as its name (kept whole in the note when it's too long for a name).
 */
export async function saveImported(db, payments, currency) {
  let added = 0;
  await db.withTransactionAsync(async () => {
    for (const payment of payments) {
      const result = await db.runAsync(
        `INSERT INTO payments (type, name, amount_minor, currency, payment_date, payment_time, note,
                               category_id, payment_method_id, import_key)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (import_key) DO NOTHING`,
        [
          payment.type,
          payment.name,
          payment.amount,
          currency,
          payment.date,
          payment.time ?? null,
          payment.note !== undefined
            ? payment.note
            : payment.description.length > NAME_MAX
              ? payment.description
              : null,
          payment.category_id ?? null,
          payment.payment_method_id ?? null,
          payment.key,
        ]
      );
      added += result.changes;
    }
  });
  return added;
}
