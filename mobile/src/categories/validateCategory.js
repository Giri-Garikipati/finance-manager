// The rules for a category's name, the same as the Python back end's
// (backend/app/schemas.py and routers/categories.py).
import { checkName } from "../checkName";

export const CATEGORY_NAME_MAX = 50;

/**
 * Checks a new or changed name against the other categories at the same level
 * (`siblings`: the other main categories, or the other sub-categories of the same one).
 * "Street food" can't appear twice in Food & dining, but "Flights" can be in both
 * Transport and Moving to Germany. Capital letters don't make a name different.
 *
 * `ignoreId` is the category being renamed, so keeping its own name isn't a clash.
 * Returns { name } (cleaned up) or { error } in plain words.
 */
export function checkCategoryName(name, siblings, ignoreId = null) {
  return checkName(name, siblings, { max: CATEGORY_NAME_MAX, ignoreId });
}
