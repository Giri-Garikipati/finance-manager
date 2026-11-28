import { migrate } from "./migrate";

// The file name of the database on the phone (in the app's own private storage).
export const DATABASE_NAME = "finance.db";

/**
 * Runs once when the app opens, before any screen appears (SQLiteProvider's onInit).
 * Brings the database up to date.
 */
export async function initDatabase(db) {
  // WAL is SQLite's faster, safer way of writing changes to disk.
  await db.execAsync("PRAGMA journal_mode = WAL");
  const { before, after } = await migrate(db);
  if (after !== before) {
    console.log(`Database upgraded from version ${before} to ${after}`);
  }
}
