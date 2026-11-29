// The rules for tags, the same as the Python back end's (backend/app/schemas.py):
// lowercase, 1 to 30 characters, at most 10 on one payment, no repeats.

export const TAG_NAME_MAX = 30;
export const TAGS_PER_PAYMENT_MAX = 10;

/**
 * One typed tag, cleaned up: "  Goa Trip " -> { name: "goa trip" }.
 * Returns { name } or { error } in plain words.
 */
export function cleanTagName(text) {
  const name = (text ?? "").trim().toLocaleLowerCase();
  if (name === "") return { error: "Type a tag first." };
  if (name.length > TAG_NAME_MAX) return { error: `Use at most ${TAG_NAME_MAX} characters.` };
  return { name };
}

/**
 * A payment's tags, cleaned up: trimmed, lowercase, empty ones and repeats dropped,
 * in the order they were added: ["Friends", " friends ", "Goa"] -> ["friends", "goa"].
 */
export function cleanTagNames(names) {
  const cleaned = [];
  for (const text of names) {
    const name = (text ?? "").trim().toLocaleLowerCase();
    if (name !== "" && !cleaned.includes(name)) cleaned.push(name);
  }
  return cleaned;
}
