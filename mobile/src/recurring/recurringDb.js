// Everything the app asks the database about recurring payments, and the "catch-up" that
// adds the payments they owe. All the recurring-payment SQL lives here.
// Changes that can be refused return { error } in plain words instead of throwing.
import { nextDue, skipMissed } from "./schedule";
import { checkEndDate } from "./validateRecurring";

const CANCELLED_ERROR = "This one is cancelled, so it can’t be changed. Set up a new one instead.";

function anchorDayOf(recurring) {
  return Number(recurring.start_date.slice(8, 10)); // the 31 in "2026-01-31"
}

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
  const anchorDay = anchorDayOf(recurring);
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

// Each recurring payment with its category's name, type and main category's name, and its
// payment method's name.
const SELECT_RECURRING = `
  SELECT r.*, c.name AS category_name, c.type AS category_type, parent.name AS category_parent_name,
         m.name AS method_name
  FROM recurring_payments r
  LEFT JOIN categories c ON c.id = r.category_id
  LEFT JOIN categories parent ON parent.id = c.parent_id
  LEFT JOIN payment_methods m ON m.id = r.payment_method_id`;

/** Every recurring payment, oldest first, with its category's and method's names. */
export async function listRecurring(db) {
  return db.getAllAsync(`${SELECT_RECURRING} ORDER BY r.id`);
}

/** One recurring payment with its names, or null if there's no such one. */
export async function getRecurring(db, id) {
  return db.getFirstAsync(`${SELECT_RECURRING} WHERE r.id = ?`, [id]);
}

/** The payments a recurring payment has added, newest first. */
export async function paymentsAddedBy(db, id) {
  return db.getAllAsync(
    "SELECT id, payment_date, amount_minor, currency FROM payments WHERE recurring_payment_id = ? ORDER BY payment_date DESC",
    [id]
  );
}

/**
 * Changes what future payments look like: name, amount, category, method, note and end
 * date (how often it repeats can't change: cancel it and set up a new one). Payments
 * already due are added first, with the old details, so a price rise never rewrites the
 * past. A cancelled one can't be changed. Returns {} or { error }.
 */
export async function updateRecurring(db, id, changes, today) {
  const current = await db.getFirstAsync("SELECT * FROM recurring_payments WHERE id = ?", [id]);
  if (!current) return { error: "This repeating payment doesn’t exist any more." };
  if (current.status === "cancelled") return { error: CANCELLED_ERROR };
  const endDate = changes.end_date ?? null;
  const endError = checkEndDate(endDate, current.start_date);
  if (endError) return { error: endError };

  await db.withTransactionAsync(async () => {
    await addDuePayments(db, current, today);
    await db.runAsync(
      `UPDATE recurring_payments
       SET name = ?, amount_minor = ?, category_id = ?, payment_method_id = ?, note = ?, end_date = ?
       WHERE id = ?`,
      [
        changes.name,
        changes.amount_minor,
        changes.category_id ?? null,
        changes.payment_method_id ?? null,
        changes.note ?? null,
        endDate,
        id,
      ]
    );
  });
  return {};
}

/** Pauses it: nothing is added while paused. Payments due before the pause are added first. */
export async function pauseRecurring(db, id, today) {
  const current = await db.getFirstAsync("SELECT * FROM recurring_payments WHERE id = ?", [id]);
  if (!current) return { error: "This repeating payment doesn’t exist any more." };
  if (current.status === "cancelled") return { error: CANCELLED_ERROR };
  await db.withTransactionAsync(async () => {
    await addDuePayments(db, current, today);
    await db.runAsync("UPDATE recurring_payments SET status = 'paused' WHERE id = ?", [id]);
  });
  return {};
}

/**
 * Resumes a paused one. The payments it missed while paused are skipped, not added; if one
 * is due today, it's added now.
 */
export async function resumeRecurring(db, id, today) {
  const current = await db.getFirstAsync("SELECT * FROM recurring_payments WHERE id = ?", [id]);
  if (!current) return { error: "This repeating payment doesn’t exist any more." };
  if (current.status === "cancelled") return { error: CANCELLED_ERROR };
  if (current.status !== "paused") return {};

  const next = skipMissed(current.next_due_date, current.frequency, anchorDayOf(current), today);
  await db.withTransactionAsync(async () => {
    await db.runAsync("UPDATE recurring_payments SET status = 'active', next_due_date = ? WHERE id = ?", [next, id]);
    await addDuePayments(db, { ...current, status: "active", next_due_date: next }, today);
  });
  return {};
}

/**
 * Cancels it for good: no more payments, and it can't be resumed. Payments due before
 * cancelling are added first; all its past payments stay in your history.
 */
export async function cancelRecurring(db, id, today) {
  const current = await db.getFirstAsync("SELECT * FROM recurring_payments WHERE id = ?", [id]);
  if (!current) return { error: "This repeating payment doesn’t exist any more." };
  await db.withTransactionAsync(async () => {
    await addDuePayments(db, current, today);
    await db.runAsync("UPDATE recurring_payments SET status = 'cancelled' WHERE id = ?", [id]);
  });
  return {};
}

/** Deletes it completely. Its past payments stay in your history (the link is emptied). */
export async function deleteRecurring(db, id) {
  await db.runAsync("DELETE FROM recurring_payments WHERE id = ?", [id]);
  return {};
}
