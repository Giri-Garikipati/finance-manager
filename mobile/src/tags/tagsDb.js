// Everything the app asks the database about tags. All the tag SQL lives here.
// Tags are created when you add one to a payment; Settings can rename or delete them.
import { checkName } from "../checkName";
import { TAG_NAME_MAX } from "./tagRules";

/** Every tag, A to Z, with how many payments use it. */
export async function listTags(db) {
  return db.getAllAsync(
    `SELECT t.id, t.name,
            (SELECT COUNT(*) FROM payment_tags pt WHERE pt.tag_id = t.id) AS payment_count
     FROM tags t
     ORDER BY t.name`
  );
}

/**
 * Gives a payment exactly these tags (already cleaned by cleanTagNames). Tags that don't
 * exist yet are created; tags the payment no longer has are unlinked (the tag itself stays
 * for other payments). The caller runs this inside the same transaction as saving the payment.
 */
export async function setPaymentTags(db, paymentId, names) {
  await db.runAsync("DELETE FROM payment_tags WHERE payment_id = ?", [paymentId]);
  for (const name of names) {
    // If a tag with this name already exists, skip creating it ("DO NOTHING"). Only that
    // one case is skipped: a name that breaks a rule (say, capital letters) still fails.
    // (INSERT OR IGNORE would quietly skip rule-breaking names too, and lose the tag.)
    await db.runAsync("INSERT INTO tags (name) VALUES (?) ON CONFLICT (name) DO NOTHING", [name]);
    await db.runAsync(
      "INSERT INTO payment_tags (payment_id, tag_id) SELECT ?, id FROM tags WHERE name = ?",
      [paymentId, name]
    );
  }
}

/**
 * Renames a tag ("goa-trip" -> "goa 2027"), saved in lowercase; its payments show the new
 * name at once. A name another tag already has is refused. Returns {} or { error }.
 */
export async function renameTag(db, id, name) {
  const checked = checkName(name, await listTags(db), { max: TAG_NAME_MAX, ignoreId: id });
  if (checked.error) return checked;
  await db.runAsync("UPDATE tags SET name = ? WHERE id = ?", [checked.name.toLocaleLowerCase(), id]);
  return {};
}

/** Deletes a tag: it's removed from its payments, and the payments are kept. */
export async function deleteTag(db, id) {
  await db.runAsync("DELETE FROM tags WHERE id = ?", [id]);
  return {};
}
