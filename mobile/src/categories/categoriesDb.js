// Everything the app asks the database about categories. All the category SQL lives here.
// Functions that can be refused (a name already used, for example) return { error } with
// a message in plain words, instead of throwing, so screens can show it.
import { checkCategoryName } from "./validateCategory";

/**
 * Every category, main ones and sub-categories, in the order they were added, each with
 * its main category's name (parent_name) and how many payments use it (payment_count).
 */
export async function listCategories(db) {
  return db.getAllAsync(
    `SELECT c.id, c.parent_id, c.name, c.type, parent.name AS parent_name,
            (SELECT COUNT(*) FROM payments p WHERE p.category_id = c.id) AS payment_count
     FROM categories c
     LEFT JOIN categories parent ON parent.id = c.parent_id
     ORDER BY c.id`
  );
}

/** The other categories at the same level: all main ones, or one main category's subs. */
async function siblingsOf(db, parentId) {
  return parentId === null
    ? db.getAllAsync("SELECT id, name FROM categories WHERE parent_id IS NULL")
    : db.getAllAsync("SELECT id, name FROM categories WHERE parent_id = ?", [parentId]);
}

/**
 * Adds a main category (give `type`, "expense" or "income") or a sub-category (give
 * `parentId`; it gets its main category's type, so the two always match).
 * Returns { id } or { error }.
 */
export async function addCategory(db, { name, type = null, parentId = null }) {
  if (parentId !== null) {
    const parent = await db.getFirstAsync("SELECT id, parent_id, type FROM categories WHERE id = ?", [parentId]);
    if (!parent) return { error: "That category doesn’t exist any more." };
    if (parent.parent_id !== null) return { error: "A sub-category can’t have sub-categories of its own." };
    type = parent.type;
  } else if (type !== "expense" && type !== "income") {
    return { error: "Choose expense or income." };
  }

  const checked = checkCategoryName(name, await siblingsOf(db, parentId));
  if (checked.error) return checked;

  const result = await db.runAsync("INSERT INTO categories (parent_id, name, type) VALUES (?, ?, ?)", [
    parentId,
    checked.name,
    type,
  ]);
  return { id: result.lastInsertRowId };
}

/**
 * Renames a category. Payments store the category's id, not its name, so they all
 * show the new name at once. Returns {} or { error }.
 */
export async function renameCategory(db, id, name) {
  const category = await db.getFirstAsync("SELECT id, parent_id FROM categories WHERE id = ?", [id]);
  if (!category) return { error: "That category doesn’t exist any more." };

  const checked = checkCategoryName(name, await siblingsOf(db, category.parent_id), id);
  if (checked.error) return checked;

  await db.runAsync("UPDATE categories SET name = ? WHERE id = ?", [checked.name, id]);
  return {};
}

/**
 * Deletes a category. Its payments are kept and become Uncategorised (the database does
 * that: ON DELETE SET NULL). A main category with sub-categories is refused until those
 * are deleted, so nothing disappears by surprise. Returns {} or { error }.
 */
export async function deleteCategory(db, id) {
  const { count } = await db.getFirstAsync("SELECT COUNT(*) AS count FROM categories WHERE parent_id = ?", [id]);
  if (count > 0) {
    return { error: `Delete its ${count} ${count === 1 ? "sub-category" : "sub-categories"} first.` };
  }
  await db.runAsync("DELETE FROM categories WHERE id = ?", [id]);
  return {};
}
