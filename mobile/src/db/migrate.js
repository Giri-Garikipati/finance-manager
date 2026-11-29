import { MIGRATIONS } from "./migrations";

/** The database was made by a newer version of the app (for example a restored backup). */
export class DatabaseTooNewError extends Error {}

/**
 * Bring a database up to the latest version, safely.
 *
 * Each change runs in a transaction together with its new version number, so if anything
 * goes wrong, both are undone and the database is exactly as it was before.
 * Returns { before, after }: the version numbers before and after.
 */
export async function migrate(db, migrations = MIGRATIONS) {
  // SQLite only checks links between tables (foreign keys) when this is switched on.
  await db.execAsync("PRAGMA foreign_keys = ON");

  const latest = migrations.length > 0 ? migrations[migrations.length - 1].version : 0;
  const { user_version: before } = await db.getFirstAsync("PRAGMA user_version");

  if (before > latest) {
    // Never touch a database we don't understand: refuse instead of risking the data.
    throw new DatabaseTooNewError(
      `This data is from a newer version of the app (database version ${before}, ` +
        `this app knows up to ${latest}). Update the app first.`,
    );
  }

  let version = before;
  for (const migration of migrations) {
    if (migration.version <= version) continue; // already applied earlier
    await db.withTransactionAsync(async () => {
      // A change is SQL, and can also have code (`run`) for things easier to write in
      // JavaScript, like adding the starter categories from a list.
      if (migration.sql) await db.execAsync(migration.sql);
      if (migration.run) await migration.run(db);
      await db.execAsync(`PRAGMA user_version = ${migration.version}`);
    });
    version = migration.version;
  }
  return { before, after: version };
}
