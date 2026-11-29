// Everything the app asks the database about recurring payments, and the "catch-up" that
// adds the payments they owe. All the recurring-payment SQL lives here.
import { nextDue } from "./schedule";

/** Should the payment due on `recurring.next_due_date` be added now? (Pure; no database.) */
export function isDue(recurring, today) {
  if (recurring.status !== "active") return false;
  if (recurring.next_due_date > today) return false;
  if (recurring.end_date !== null && recurring.next_due_date > recurring.end_date) return false;
  return true;
}

/**
 * Adds every payment one recurring payment owes up to `today`, and moves its next due
 * date past them. Doesn't open a transaction itself: the caller wraps it in one, so the
 * payments and the new due date are saved together or not at all.
 * Returns how many payments were added.
 */
export async function addDuePayments(db, recurring, today) {
  const anchorDay = Number(recurring.start_date.slice(8, 10)); // the 31 in "2026-01-31"
  let due = { ...recurring };
  let added = 0;
  while (isDue(due, today)) {
    const result = await db.runAsync(
      `INSERT INTO payments
         (type, name, amount_minor, currency, payment_date, note, category_id, payment_method_id, recurring_payment_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       -- Already added for this date (say, by a check a moment earlier)? Then skip it.
       ON CONFLICT (recurring_payment_id, payment_date) DO NOTHING`,
      [
        due.type,
        due.name,
        due.amount_minor,
        due.currency,
        due.next_due_date,
        due.note,
        due.category_id,
        due.payment_method_id,
        due.id,
      ]
    );
    added += result.changes;
    due = { ...due, next_due_date: nextDue(due.next_due_date, due.frequency, anchorDay) };
  }
  if (due.next_due_date !== recurring.next_due_date) {
    await db.runAsync("UPDATE recurring_payments SET next_due_date = ? WHERE id = ?", [due.next_due_date, due.id]);
  }
  return added;
}

/**
 * The catch-up: adds every payment that any recurring payment owes up to `today`.
 * Safe to run any number of times: the second run finds nothing due. Returns how many
 * payments were added.
 */
export async function catchUp(db, today) {
  const candidates = await db.getAllAsync(
    "SELECT * FROM recurring_payments WHERE status = 'active' AND next_due_date <= ?",
    [today]
  );
  let added = 0;
  for (const recurring of candidates) {
    await db.withTransactionAsync(async () => {
      added += await addDuePayments(db, recurring, today);
    });
  }
  return added;
}

// If the app asks for a catch-up while one is still running (say, opening and coming back
// to the front at the same moment), it waits for that one instead of starting another.
let running = null;

/** catchUp, but never two at once. */
export function catchUpOnce(db, today) {
  if (!running) {
    running = catchUp(db, today).finally(() => {
      running = null;
    });
  }
  return running;
}

/**
 * Saves a new recurring payment (checked by validatePayment and validateRecurring) and adds
 * the payments due so far, all in one transaction. `recurring` holds the payment's fields
 * plus frequency, start_date and end_date. Returns { id, added }.
 */
export async function addRecurring(db, recurring, today) {
  let id;
  let added = 0;
  await db.withTransactionAsync(async () => {
    const result = await db.runAsync(
      `INSERT INTO recurring_payments
         (type, name, amount_minor, currency, category_id, payment_method_id, note,
          frequency, start_date, end_date, next_due_date)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        recurring.type,
        recurring.name,
        recurring.amount_minor,
        recurring.currency,
        recurring.category_id ?? null,
        recurring.payment_method_id ?? null,
        recurring.note ?? null,
        recurring.frequency,
        recurring.start_date,
        recurring.end_date ?? null,
        recurring.start_date, // the first payment is due on the start date
      ]
    );
    id = result.lastInsertRowId;
    const saved = await db.getFirstAsync("SELECT * FROM recurring_payments WHERE id = ?", [id]);
    added = await addDuePayments(db, saved, today);
  });
  return { id, added };
}

/** Deletes every recurring payment (their payments are kept). Only the preview's test-data button uses this. */
export async function deleteAllRecurring(db) {
  await db.runAsync("DELETE FROM recurring_payments");
}

/** How many recurring payments are saved. */
export async function countRecurring(db) {
  const row = await db.getFirstAsync("SELECT COUNT(*) AS count FROM recurring_payments");
  return row.count;
}

/** Every recurring payment, oldest first, with its category's and method's names. */
export async function listRecurring(db) {
  return db.getAllAsync(
    `SELECT r.*, c.name AS category_name, parent.name AS category_parent_name, m.name AS method_name
     FROM recurring_payments r
     LEFT JOIN categories c ON c.id = r.category_id
     LEFT JOIN categories parent ON parent.id = c.parent_id
     LEFT JOIN payment_methods m ON m.id = r.payment_method_id
     ORDER BY r.id`
  );
}
