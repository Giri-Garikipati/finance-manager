// Saving your light/dark choice in the settings table.
import { cleanAppearance } from "./appearance";

const KEY = "appearance";

/** Your choice: "system" (follow the phone, the default), "light" or "dark". */
export async function getAppearance(db) {
  const row = await db.getFirstAsync("SELECT value FROM settings WHERE key = ?", [KEY]);
  return cleanAppearance(row?.value);
}

/** Saves your choice; anything else than the three choices is refused. */
export async function setAppearance(db, appearance) {
  if (cleanAppearance(appearance) !== appearance) throw new Error(`Not an appearance: ${appearance}`);
  await db.runAsync(
    `INSERT INTO settings (key, value) VALUES (?, ?)
     ON CONFLICT (key) DO UPDATE SET value = excluded.value`,
    [KEY, appearance]
  );
}
