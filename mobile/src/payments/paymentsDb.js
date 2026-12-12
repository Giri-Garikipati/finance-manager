// Everything the app asks the database about payments. Screens call these functions
// instead of writing SQL themselves, so all the payment SQL lives in this one file.
//
// `db` is the open database: expo-sqlite's on the phone, an in-memory one in tests.
// The "?" marks are filled in by SQLite with the values in the list, which keeps
// typed text from ever being treated as SQL.
import { monthDays, monthOf } from "../dates";
import { personIdFor } from "../people/peopleDb";
import { setPaymentTags } from "../tags/tagsDb";

/** For the category filter: payments with no category. */
export const UNCATEGORISED = "none";

/** For the payment method filter: payments with no method. */
export const NO_METHOD = "none";

/** For the tag filter: payments with no tags. */
export const NO_TAGS = "none";

// Joins a payment's tag names into one text, separated by an invisible character (number
// 31, "unit separator") that nobody types, so a tag can contain any normal character.
const TAG_SEPARATOR = "\u001f";

// Each payment together with its category's name, type and main category's name, its
// payment method's name and its tags. LEFT JOIN keeps payments that have no category or
// method (those columns are then empty).
const SELECT_PAYMENTS = `
  SELECT p.id, p.type, p.name, p.amount_minor, p.currency, p.payment_date, p.payment_time, p.note,
         p.category_id, c.name AS category_name, c.type AS category_type,
         parent.name AS category_parent_name,
         p.payment_method_id, m.name AS method_name, p.recurring_payment_id,
         p.person_id, pe.name AS person_name, p.remind_on,
         (SELECT group_concat(t.name, char(31))
          FROM payment_tags pt JOIN tags t ON t.id = pt.tag_id
          WHERE pt.payment_id = p.id) AS tag_list
  FROM payments p
  LEFT JOIN categories c ON c.id = p.category_id
  LEFT JOIN categories parent ON parent.id = c.parent_id
  LEFT JOIN payment_methods m ON m.id = p.payment_method_id
  LEFT JOIN people pe ON pe.id = p.person_id`;

/** Turns the joined tag text into a list, A to Z: "goa␟friends" -> ["friends", "goa"]. */
function withTags({ tag_list, ...payment }) {
  return { ...payment, tags: tag_list ? tag_list.split(TAG_SEPARATOR).sort() : [] };
}

/**
 * The payments in one month ("2026-11"), newest first. Optional filters, all combined:
 * - search: only those whose name or note contains it (capital letters don't matter)
 * - categoryId: only that category; a main category includes its sub-categories.
 *   UNCATEGORISED gives the payments with no category.
 * - methodId: only that payment method; NO_METHOD gives the payments with none.
 * - tagId: only those with that tag; NO_TAGS gives the payments with no tags.
 */
export async function listPayments(db, { month, search = "", categoryId = null, methodId = null, tagId = null }) {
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

  // EXISTS asks "is there at least one link row for this payment (and this tag)?"
  if (tagId === NO_TAGS) {
    sql += " AND NOT EXISTS (SELECT 1 FROM payment_tags pt WHERE pt.payment_id = p.id)";
  } else if (tagId !== null) {
    sql += " AND EXISTS (SELECT 1 FROM payment_tags pt WHERE pt.payment_id = p.id AND pt.tag_id = ?)";
    params.push(tagId);
  }

  // Newest day first; on the same day, the one added last first.
  // Newest day first; within a day the latest time first, then payments with no time.
  sql += " ORDER BY p.payment_date DESC, p.payment_time IS NULL, p.payment_time DESC, p.id DESC";
  return (await db.getAllAsync(sql, params)).map(withTags);
}

/** One payment by its id, or null if there's no such payment (for example, deleted). */
export async function getPayment(db, id) {
  const row = await db.getFirstAsync(`${SELECT_PAYMENTS} WHERE p.id = ?`, [id]);
  return row ? withTags(row) : null;
}

/**
 * Saves changes to one payment, tags included. The payment and its tags are saved in one
 * transaction: all of it or none of it. Returns true if it existed and was changed.
 */
export async function updatePayment(db, id, payment) {
  let changed = false;
  await db.withTransactionAsync(async () => {
    const result = await db.runAsync(
      `UPDATE payments
       SET type = ?, name = ?, amount_minor = ?, currency = ?, payment_date = ?, note = ?, category_id = ?,
           payment_method_id = ?, payment_time = ?, person_id = ?, remind_on = ?, updated_at = datetime('now')
       WHERE id = ?`,
      [...(await values(db, payment)), id]
    );
    changed = result.changes === 1;
    if (changed) await setPaymentTags(db, id, payment.tags ?? []);
  });
  return changed;
}

/** Deletes one payment (its tag links go with it). Returns true if it existed. */
export async function deletePayment(db, id) {
  const result = await db.runAsync("DELETE FROM payments WHERE id = ?", [id]);
  return result.changes === 1;
}

/**
 * Saves a payment checked by validatePayment, with its tags, in one transaction (all of it
 * or none of it). Returns its new id.
 */
export async function addPayment(db, payment) {
  let id;
  await db.withTransactionAsync(async () => {
    const result = await db.runAsync(
      `INSERT INTO payments (type, name, amount_minor, currency, payment_date, note, category_id, payment_method_id,
                             payment_time, person_id, remind_on)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      await values(db, payment)
    );
    id = result.lastInsertRowId;
    await setPaymentTags(db, id, payment.tags ?? []);
  });
  return id;
}

/**
 * A payment's fields in the order the INSERT and UPDATE above list them. `person` is a name
 * ("Mom"), turned into the person's id here (adding them if new), inside the caller's
 * transaction. Only an expense for someone has a reminder date.
 */
async function values(db, payment) {
  const personId = payment.person ? await personIdFor(db, payment.person) : null;
  const remindOn = personId && payment.type === "expense" ? (payment.remind_on ?? null) : null;
  return [
    payment.type,
    payment.name,
    payment.amount_minor,
    payment.currency,
    payment.payment_date,
    payment.note ?? null,
    payment.category_id ?? null, // no category: Uncategorised
    payment.payment_method_id ?? null, // no method
    payment.payment_time ?? null, // no time
    personId, // nobody: your own payment
    remindOn, // no reminder
  ];
}

/** How many payments are saved. */
export async function countPayments(db) {
  const row = await db.getFirstAsync("SELECT COUNT(*) AS count FROM payments");
  return row.count;
}

/**
 * The months of the first and the last payment, like { first: "2026-06", last: "2026-12" },
 * or null when there are none. The month pickers use it so you can't land on empty years.
 */
export async function paymentMonthRange(db) {
  const row = await db.getFirstAsync("SELECT MIN(payment_date) AS first, MAX(payment_date) AS last FROM payments");
  return row.first ? { first: monthOf(row.first), last: monthOf(row.last) } : null;
}

/** Deletes every payment. Only the preview's test-data button uses this. */
export async function deleteAllPayments(db) {
  await db.runAsync("DELETE FROM payments");
}
