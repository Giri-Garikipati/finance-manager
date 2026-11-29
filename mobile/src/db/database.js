import { todayKey } from "../dates";
import { catchUpOnce } from "../recurring/recurringDb";
import { migrate } from "./migrate";

// The file name of the database on the phone (in the app's own private storage).
export const DATABASE_NAME = "finance.db";

/**
 * Runs once when the app opens, before any screen appears (SQLiteProvider's onInit).
 * Brings the database up to date, then adds the payments recurring payments owe.
 */
export async function initDatabase(db) {
  // WAL is SQLite's faster, safer way of writing changes to disk.
  await db.execAsync("PRAGMA journal_mode = WAL");
  const { before, after } = await migrate(db);
  if (after !== before) {
    console.log(`Database upgraded from version ${before} to ${after}`);
  }

  // A problem in the catch-up must never stop the app from opening, so it's caught here;
  // it runs again next time the app opens or comes back to the front. catchUpOnce makes
  // sure it never runs twice at the same moment (see CatchUpOnReturn).
  try {
    const added = await catchUpOnce(db, todayKey());
    if (added > 0) console.log(`Added ${added} payments from recurring payments`);
  } catch (error) {
    console.error("Couldn't add the payments recurring payments owe", error);
  }
}
