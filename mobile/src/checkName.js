// One name check for every list you can edit: categories, payment methods and tags.

/**
 * Checks a new or changed name against the others in the same list.
 * Capital letters and spaces around the name don't make it different.
 *
 * others:   the other items in the list, each with an id and a name
 * max:      the longest name allowed
 * ignoreId: the item being renamed, so keeping its own name isn't a clash
 *
 * Returns { name } (spaces around it removed) or { error } in plain words.
 */
export function checkName(name, others, { max, ignoreId = null }) {
  const clean = (name ?? "").trim();
  if (clean === "") {
    return { error: "Give it a name." };
  }
  if (clean.length > max) {
    return { error: `Use at most ${max} characters.` };
  }
  const lower = clean.toLocaleLowerCase();
  const taken = others.some((other) => other.id !== ignoreId && other.name.toLocaleLowerCase() === lower);
  if (taken) {
    return { error: `“${clean}” is already in this list.` };
  }
  return { name: clean };
}
