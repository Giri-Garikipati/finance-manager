// Everything the app asks the database about payments. Screens call these functions
// instead of writing SQL themselves, so all the payment SQL lives in this one file.
//
// `db` is the open database: expo-sqlite's on the phone, an in-memory one in tests.
// The "?" marks are filled in by SQLite with the values in the list, which keeps
// typed text from ever being treated as SQL.
import { monthDays } from "../dates";

/** For the category filter: payments with no category. */
export const UNCATEGORISED = "none";

/** For the payment method filter: payments with no method. */
export const NO_METHOD = "none";

// Each payment together with its category's name, type and main category's name, and its
// payment method's name. LEFT JOIN keeps payments that have no category or method (those
// columns are then empty).
const SELECT_PAYMENTS = `
  SELECT p.id, p.type, p.name, p.amount_minor, p.currency, p.payment_date, p.note,
         p.category_id, c.name AS category_name, c.type AS category_type,
         parent.name AS category_parent_name,
         p.payment_method_id, m.name AS method_name
  FROM payments p
  LEFT JOIN categories c ON c.id = p.category_id
  LEFT JOIN categories parent ON parent.id = c.parent_id
  LEFT JOIN payment_methods m ON m.id = p.payment_method_id`;

/**
 * The payments in one month ("2026-11"), newest first. Optional filters, all combined:
 * - search: only those whose name or note contains it (capital letters don't matter)
 * - categoryId: only that category; a main category includes its sub-categories.
 *   UNCATEGORISED gives the payments with no category.
 * - methodId: only that payment method; NO_METHOD gives the payments with none.
 */
export async function listPayments(db, { month, search = "", categoryId = null, methodId = null }) {
  const { first, last } = monthDays(month);
  let sql = `${SELECT_PAYMENTS} WHERE p.payment_date BETWEEN ? AND ?`;
  const params = [first, last];

  const text = search.trim();
  if (text !== "") {
    // LIKE '%swig%' means "contains swig". In LIKE, % and _ are wildcards, so a typed
    // % or _ (or the \ used to mark them) gets a \ in front to mean just itself.
    const pattern = `%${text.replace(/[\\%_]/g, (character) => `\\${character}`)}%`;
    sql += " AND (p.name LIKE ? ESCAPE '\\' OR p.note LIKE ? ESCAPE '\\')";
    params.push(pattern, pattern);
  }

  if (categoryId === UNCATEGORISED) {
    sql += " AND p.category_id IS NULL";
  } else if (categoryId !== null) {
    // The category itself, or one of its sub-categories (whose parent is this category).
    sql += " AND (p.category_id = ? OR c.parent_id = ?)";
    params.push(categoryId, categoryId);
  }

  if (methodId === NO_METHOD) {
    sql += " AND p.payment_method_id IS NULL";
  } else if (methodId !== null) {
    sql += " AND p.payment_method_id = ?";
    params.push(methodId);
  }

  // Newest day first; on the same day, the one added last first.
  sql += " ORDER BY p.payment_date DESC, p.id DESC";
  return db.getAllAsync(sql, params);
}

/** One payment by its id, or null if there's no such payment (for example, deleted). */
export async function getPayment(db, id) {
  return db.getFirstAsync(`${SELECT_PAYMENTS} WHERE p.id = ?`, [id]);
}

/** Saves changes to one payment. Returns true if it existed and was changed. */
export async function updatePayment(db, id, payment) {
  const result = await db.runAsync(
    `UPDATE payments
     SET type = ?, name = ?, amount_minor = ?, currency = ?, payment_date = ?, note = ?, category_id = ?,
         payment_method_id = ?, updated_at = datetime('now')
     WHERE id = ?`,
    [...values(payment), id]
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
    `INSERT INTO payments (type, name, amount_minor, currency, payment_date, note, category_id, payment_method_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    values(payment)
  );
  return result.lastInsertRowId;
}

/** A payment's fields in the order the INSERT and UPDATE above list them. */
function values(payment) {
  return [
    payment.type,
    payment.name,
    payment.amount_minor,
    payment.currency,
    payment.payment_date,
    payment.note ?? null,
    payment.category_id ?? null, // no category: Uncategorised
    payment.payment_method_id ?? null, // no method
  ];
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
