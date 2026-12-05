// Copying the whole database into one plain object for a backup, and putting one back.
import { MIGRATIONS } from "../db/migrations";
import { BackupError } from "./lock";

/** The newest database version this app knows. */
export const LATEST_VERSION = MIGRATIONS[MIGRATIONS.length - 1].version;

// Every table in a backup, in an order where each table comes after the tables it points to
// (a payment points to its category, so categories come first). Restoring adds rows in this
// order and deletes them in the opposite order, so no row ever points to a missing one.
// `order` sorts the rows; for categories, main ones come before their sub-categories.
export const BACKUP_TABLES = [
  { name: "categories", order: "parent_id IS NOT NULL, id" },
  { name: "payment_methods", order: "id" },
  { name: "sorting_rules", order: "id" },
  { name: "tags", order: "id" },
  { name: "recurring_payments", order: "id" },
  { name: "people", order: "id" }, // before payments, which point to them
  { name: "payments", order: "id" },
  { name: "payment_tags", order: "payment_id, tag_id" },
  { name: "balance_checks", order: "id" },
  { name: "settings", order: "key" },
];

const LAST_BACKUP_KEY = "last_backup_at";

const DAMAGED = "This backup file is damaged.";

/**
 * Everything in the database, as { version, tables: { payments: [ {id, name, ...}, ...], ... } }.
 * version is the database version, so a restore knows which app version made it.
 */
export async function readBackupData(db) {
  const { user_version: version } = await db.getFirstAsync("PRAGMA user_version");
  const tables = {};
  for (const table of BACKUP_TABLES) {
    tables[table.name] = await db.getAllAsync(`SELECT * FROM ${table.name} ORDER BY ${table.order}`);
  }
  return { version, tables };
}

/** How many of the things people care about are in some backup data, for the "replace?" question. */
export function countItems(data) {
  const count = (name) => data.tables[name]?.length ?? 0;
  return {
    payments: count("payments"),
    recurring: count("recurring_payments"),
    categories: count("categories"),
    methods: count("payment_methods"),
    tags: count("tags"),
  };
}

/**
 * Checks that unlocked backup data has the right shape before anything on the phone changes.
 * Throws BackupError with a message to show.
 */
export function checkBackupData(data) {
  if (!data || typeof data !== "object" || !Number.isInteger(data.version) || data.version < 1) {
    throw new BackupError(DAMAGED);
  }
  if (data.version > LATEST_VERSION) {
    throw new BackupError("This backup was made by a newer version of the app. Update the app first.");
  }
  if (!data.tables || typeof data.tables !== "object") throw new BackupError(DAMAGED);

  const known = new Set(BACKUP_TABLES.map((table) => table.name));
  for (const [name, rows] of Object.entries(data.tables)) {
    if (!known.has(name) || !Array.isArray(rows)) throw new BackupError(DAMAGED);
    for (const row of rows) {
      if (!row || typeof row !== "object" || Array.isArray(row)) throw new BackupError(DAMAGED);
      // A database only holds text, numbers and empty values.
      const fine = Object.values(row).every(
        (value) => value === null || typeof value === "string" || Number.isFinite(value)
      );
      if (!fine) throw new BackupError(DAMAGED);
    }
  }
}

/**
 * Replaces everything in the database with the backup's data, all or nothing: it runs in one
 * transaction, so if any row is refused (by a database rule), nothing on the phone changes.
 *
 * - Tables in the backup are emptied and filled from it; it replaces, never merges.
 * - A backup from an older app version may miss newer columns: they get their default
 *   values, the same way the app's own upgrades add them. A table the backup doesn't have
 *   at all keeps what the phone has.
 * - "Last backup" becomes backedUpAt (when the backup file was made).
 */
export async function restoreBackupData(db, data, backedUpAt) {
  checkBackupData(data);
  const present = BACKUP_TABLES.filter((table) => data.tables[table.name]);

  await db.withTransactionAsync(async () => {
    for (const table of [...present].reverse()) {
      await db.runAsync(`DELETE FROM ${table.name}`);
    }
    for (const table of present) {
      // Column names come from the database itself, never from the file, so a made-up
      // file can't slip its own SQL in. Columns the file has but the table doesn't are skipped.
      const columns = (await db.getAllAsync(`PRAGMA table_info(${table.name})`)).map((column) => column.name);
      for (const row of data.tables[table.name]) {
        const used = columns.filter((column) => Object.prototype.hasOwnProperty.call(row, column));
        if (used.length === 0) throw new BackupError(DAMAGED);
        await db.runAsync(
          `INSERT INTO ${table.name} (${used.join(", ")}) VALUES (${used.map(() => "?").join(", ")})`,
          used.map((column) => row[column])
        );
      }
    }
    await setLastBackup(db, backedUpAt);
  });
}

/** When the last backup was made (an ISO date-time), or null if never. */
export async function getLastBackup(db) {
  const row = await db.getFirstAsync("SELECT value FROM settings WHERE key = ?", [LAST_BACKUP_KEY]);
  return row ? row.value : null;
}

/** Remembers when the last backup was made. */
export async function setLastBackup(db, isoDateTime) {
  await db.runAsync(
    `INSERT INTO settings (key, value) VALUES (?, ?)
     ON CONFLICT (key) DO UPDATE SET value = excluded.value`,
    [LAST_BACKUP_KEY, isoDateTime]
  );
}
