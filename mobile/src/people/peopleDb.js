// Everything the app asks the database about people: the ones you pay for, who pay you back
// (Mom, a flatmate). All the people SQL lives here. A person is added the first time you pick
// a new name on a payment; Settings → People can rename or delete them.
import { checkName } from "../checkName";

export const PERSON_NAME_MAX = 30;

/**
 * A typed name, cleaned: "  Mom " -> { name: "Mom" }, "Ravi  Kumar" -> { name: "Ravi Kumar" }.
 * Empty -> { name: null } (nobody). Too long -> { error }.
 */
export function cleanPersonName(text) {
  const name = String(text ?? "").trim().replace(/\s+/g, " ");
  if (name === "") return { name: null };
  if (name.length > PERSON_NAME_MAX) return { error: `Use at most ${PERSON_NAME_MAX} characters.` };
  return { name };
}

/** Everyone, A to Z, with how many payments are linked to them. */
export async function listPeople(db) {
  return db.getAllAsync(
    `SELECT pe.id, pe.name,
            (SELECT COUNT(*) FROM payments p WHERE p.person_id = pe.id) AS payment_count
     FROM people pe
     ORDER BY pe.name COLLATE NOCASE`
  );
}

/**
 * The id of the person with this name, adding them if they're new. Capital letters don't
 * matter ("mom" finds "Mom"). The caller runs this inside the transaction that saves the payment.
 */
export async function personIdFor(db, name) {
  // Skip adding only when the name already exists ("DO NOTHING"); any other problem still fails.
  await db.runAsync("INSERT INTO people (name) VALUES (?) ON CONFLICT (name) DO NOTHING", [name]);
  // The name column ignores capital letters (COLLATE NOCASE), so "= ?" finds "Mom" for "mom".
  const row = await db.getFirstAsync("SELECT id FROM people WHERE name = ?", [name]);
  return row.id;
}

/** Renames a person; their payments show the new name at once. Returns {} or { error }. */
export async function renamePerson(db, id, name) {
  const checked = checkName(name, await listPeople(db), { max: PERSON_NAME_MAX, ignoreId: id });
  if (checked.error) return checked;
  await db.runAsync("UPDATE people SET name = ? WHERE id = ?", [checked.name, id]);
  return {};
}

/**
 * Deletes a person with no payments. One with payments is refused (the database would refuse
 * it too), because those payments would otherwise count as your own spending.
 * Returns {} or { error }.
 */
export async function deletePerson(db, id) {
  const row = await db.getFirstAsync("SELECT COUNT(*) AS count FROM payments WHERE person_id = ?", [id]);
  if (row.count > 0) {
    return { error: "Payments are linked to this name. Change or delete those payments first." };
  }
  await db.runAsync("DELETE FROM people WHERE id = ?", [id]);
  return {};
}

/** Deletes everyone. Only the preview's test-data button uses this, after deleting all payments. */
export async function deleteAllPeople(db) {
  await db.runAsync("DELETE FROM people");
}
