// Sorting rules in the database: listing, adding, changing, deleting, and sorting the
// payments that have no category yet.
import { checkRule, matchRules } from "./rules";

/**
 * Every rule, A to Z by word, with the names of its category and payment method:
 * [{ id, keyword, category_id, category_name, category_parent_name, category_type,
 *    payment_method_id, method_name, label }]
 */
export async function listRules(db) {
  return db.getAllAsync(
    `SELECT r.id, r.keyword, r.category_id, c.name AS category_name, parent.name AS category_parent_name,
            c.type AS category_type, r.payment_method_id, m.name AS method_name, r.label
     FROM sorting_rules r
     LEFT JOIN categories c ON c.id = r.category_id
     LEFT JOIN categories parent ON parent.id = c.parent_id
     LEFT JOIN payment_methods m ON m.id = r.payment_method_id
     ORDER BY r.keyword`
  );
}

/** Adds a rule ({ keyword, categoryId, methodId, label }). Returns { id } or { error }. */
export async function addRule(db, input) {
  const checked = checkRule(input, await listRules(db));
  if (checked.error) return checked;
  const { keyword, category_id, payment_method_id, label } = checked.rule;
  const result = await db.runAsync(
    "INSERT INTO sorting_rules (keyword, category_id, payment_method_id, label) VALUES (?, ?, ?, ?)",
    [keyword, category_id, payment_method_id, label]
  );
  return { id: result.lastInsertRowId };
}

/** Changes a rule. Returns {} or { error }. */
export async function updateRule(db, id, input) {
  const checked = checkRule(input, await listRules(db), id);
  if (checked.error) return checked;
  const { keyword, category_id, payment_method_id, label } = checked.rule;
  await db.runAsync(
    "UPDATE sorting_rules SET keyword = ?, category_id = ?, payment_method_id = ?, label = ? WHERE id = ?",
    [keyword, category_id, payment_method_id, label, id]
  );
  return {};
}

/** Deletes a rule. Payments it sorted before keep their category. */
export async function deleteRule(db, id) {
  await db.runAsync("DELETE FROM sorting_rules WHERE id = ?", [id]);
}

/**
 * "Always put payments with this word in this category": from the import review. If a rule
 * with this word already exists, its category changes and the rest of it stays.
 * Returns { id } or { error }.
 */
export async function rememberCategory(db, keyword, categoryId) {
  const rules = await listRules(db);
  const existing = rules.find((rule) => rule.keyword.toUpperCase() === String(keyword).trim().toUpperCase());
  if (existing) {
    const result = await updateRule(db, existing.id, {
      keyword: existing.keyword,
      categoryId,
      methodId: existing.payment_method_id,
      label: existing.label,
    });
    return result.error ? result : { id: existing.id };
  }
  return addRule(db, { keyword, categoryId });
}

/** How many payments have no category yet. */
export async function countUncategorised(db) {
  const row = await db.getFirstAsync("SELECT COUNT(*) AS n FROM payments WHERE category_id IS NULL");
  return row.n;
}

/**
 * Runs the rules over payments with no category or no payment method, filling only what's
 * empty: a category or method you chose is never changed, and names stay as they are.
 * The text matched is the payment's name and note (where an import keeps the bank's text).
 * Returns { categorised, methods }: how many payments got a category, and a method.
 */
export async function sortUncategorised(db) {
  const rules = await listRules(db);
  const payments = await db.getAllAsync(
    `SELECT id, type, name, note, category_id, payment_method_id FROM payments
     WHERE category_id IS NULL OR payment_method_id IS NULL`
  );
  let categorised = 0;
  let methods = 0;
  await db.withTransactionAsync(async () => {
    for (const payment of payments) {
      const matched = matchRules(`${payment.name} ${payment.note ?? ""}`, payment.type, rules);
      const categoryId = payment.category_id ?? matched.category?.category_id ?? null;
      const methodId = payment.payment_method_id ?? matched.method?.payment_method_id ?? null;
      if (categoryId === payment.category_id && methodId === payment.payment_method_id) continue;
      await db.runAsync(
        "UPDATE payments SET category_id = ?, payment_method_id = ?, updated_at = datetime('now') WHERE id = ?",
        [categoryId, methodId, payment.id]
      );
      if (payment.category_id === null && categoryId !== null) categorised++;
      if (payment.payment_method_id === null && methodId !== null) methods++;
    }
  });
  return { categorised, methods };
}
