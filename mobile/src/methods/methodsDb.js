// Everything the app asks the database about payment methods. All the method SQL lives here.
// Changes that can be refused return { error } in plain words instead of throwing.
import { checkName } from "../checkName";

export const METHOD_NAME_MAX = 30;

/** Every payment method in the order it was added, with how many payments use it. */
export async function listMethods(db) {
  return db.getAllAsync(
    `SELECT m.id, m.name,
            (SELECT COUNT(*) FROM payments p WHERE p.payment_method_id = m.id) AS payment_count
     FROM payment_methods m
     ORDER BY m.id`
  );
}

/** Adds a method, like "HDFC credit card". Returns { id } or { error }. */
export async function addMethod(db, name) {
  const checked = checkName(name, await listMethods(db), { max: METHOD_NAME_MAX });
  if (checked.error) return checked;
  const result = await db.runAsync("INSERT INTO payment_methods (name) VALUES (?)", [checked.name]);
  return { id: result.lastInsertRowId };
}

/** Renames a method; its payments show the new name at once. Returns {} or { error }. */
export async function renameMethod(db, id, name) {
  const checked = checkName(name, await listMethods(db), { max: METHOD_NAME_MAX, ignoreId: id });
  if (checked.error) return checked;
  await db.runAsync("UPDATE payment_methods SET name = ? WHERE id = ?", [checked.name, id]);
  return {};
}

/** Deletes a method. Its payments are kept and have no method any more (SET NULL). */
export async function deleteMethod(db, id) {
  await db.runAsync("DELETE FROM payment_methods WHERE id = ?", [id]);
  return {};
}
