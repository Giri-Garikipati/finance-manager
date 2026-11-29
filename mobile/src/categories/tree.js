// Plain functions for showing categories; no database, so they're quick to test.

/**
 * How a category is written for people: "Food & dining › Food delivery" for a
 * sub-category, just "Shopping" for a main one, "Uncategorised" for none.
 * `category` has a name and, for a sub-category, parent_name.
 */
export function categoryLabel(category) {
  if (!category) return "Uncategorised";
  return category.parent_name ? `${category.parent_name} › ${category.name}` : category.name;
}

/**
 * Turns the flat list from listCategories into main categories, each with its
 * sub-categories, keeping only one type ("expense" or "income"):
 * [{ id: 1, name: "Food & dining", ..., subs: [{ id: 2, name: "Groceries", ... }] }]
 */
export function groupCategories(categories, type) {
  const mains = categories
    .filter((category) => category.parent_id === null && category.type === type)
    .map((main) => ({ ...main, subs: [] }));
  const byId = new Map(mains.map((main) => [main.id, main]));
  for (const category of categories) {
    if (category.parent_id !== null && byId.has(category.parent_id)) {
      byId.get(category.parent_id).subs.push(category);
    }
  }
  return mains;
}

/**
 * Main categories (from groupCategories) with the most-used first: by how many payments
 * use the category or any of its sub-categories. Equal ones keep their usual order, so a
 * new phone shows the starter list as it is.
 */
export function sortByUse(mains) {
  const uses = (main) => main.payment_count + main.subs.reduce((sum, sub) => sum + sub.payment_count, 0);
  return mains
    .map((main, index) => ({ main, index, uses: uses(main) }))
    .sort((a, b) => b.uses - a.uses || a.index - b.index)
    .map((entry) => entry.main);
}

/**
 * The categories whose name contains `text` (capital letters don't matter), as a flat
 * list for the picker's search: a match in a main category's name or a sub-category's.
 */
export function searchCategories(categories, text) {
  const wanted = text.trim().toLocaleLowerCase();
  if (wanted === "") return [];
  return categories.filter((category) => category.name.toLocaleLowerCase().includes(wanted));
}
