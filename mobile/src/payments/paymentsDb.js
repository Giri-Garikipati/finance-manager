// Everything the app asks the database about payments. Screens call these functions
// instead of writing SQL themselves, so all the payment SQL lives in this one file.
//
// `db` is the open database: expo-sqlite's on the phone, an in-memory one in tests.
// The "?" marks are filled in by SQLite with the values in the list, which keeps
// typed text from ever being treated as SQL.
import { monthDays } from "../dates";

const COLUMNS = "id, type, name, amount_minor, currency, payment_date, note";

/**
 * The payments in one month ("2026-11"), newest first, optionally only those whose
 * name or note contains `search` (upper or lower case doesn't matter).
 */
export async function listPayments(db, { month, search = "" }) {
  const { first, last } = monthDays(month);
  let sql = `SELECT ${COLUMNS} FROM payments WHERE payment_date BETWEEN ? AND ?`;
  const params = [first, last];

  const text = search.trim();
  if (text !== "") {
    // LIKE '%swig%' means "contains swig". In LIKE, % and _ are wildcards, so a typed
    // % or _ (or the \ used to mark them) gets a \ in front to mean just itself.
    const pattern = `%${text.replace(/[\\%_]/g, (character) => `\\${character}`)}%`;
    sql += " AND (name LIKE ? ESCAPE '\\' OR note LIKE ? ESCAPE '\\')";
    params.push(pattern, pattern);
  }

  // Newest day first; on the same day, the one added last first.
  sql += " ORDER BY payment_date DESC, id DESC";
  return db.getAllAsync(sql, params);
}

/** One payment by its id, or null if there's no such payment (for example, deleted). */
export async function getPayment(db, id) {
  return db.getFirstAsync(`SELECT ${COLUMNS} FROM payments WHERE id = ?`, [id]);
}

/** Saves changes to one payment. Returns true if it existed and was changed. */
export async function updatePayment(db, id, payment) {
  const result = await db.runAsync(
    `UPDATE payments
     SET type = ?, name = ?, amount_minor = ?, currency = ?, payment_date = ?, note = ?,
         updated_at = datetime('now')
     WHERE id = ?`,
    [payment.type, payment.name, payment.amount_minor, payment.currency, payment.payment_date, payment.note, id]
  );
  return result.changes === 1;
}

/** Deletes one payment. Returns true if it existed. */
export async function deletePayment(db, id) {
  const result = await db.runAsync("DELETE FROM payments WHERE id = ?", [id]);
  return result.changes === 1;
}

/** Saves a payment checked by validatePayment. Returns its new id. */
export async function addPayment(db, payment) {
  const result = await db.runAsync(
    `INSERT INTO payments (type, name, amount_minor, currency, payment_date, note)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [payment.type, payment.name, payment.amount_minor, payment.currency, payment.payment_date, payment.note]
  );
  return result.lastInsertRowId;
}

/** How many payments are saved. */
export async function countPayments(db) {
  const row = await db.getFirstAsync("SELECT COUNT(*) AS count FROM payments");
  return row.count;
}

/** Deletes every payment. Only the preview's test-data button uses this. */
export async function deleteAllPayments(db) {
  await db.runAsync("DELETE FROM payments");
}
