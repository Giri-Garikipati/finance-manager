/** @jest-environment node */
import { openMemoryDatabase } from "./memoryDatabase";
import { DatabaseTooNewError, migrate } from "./migrate";
import { MIGRATIONS } from "./migrations";

const LATEST = MIGRATIONS[MIGRATIONS.length - 1].version;

async function version(db) {
  return (await db.getFirstAsync("PRAGMA user_version")).user_version;
}

async function tableExists(db, name) {
  const row = await db.getFirstAsync("SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?", [name]);
  return row !== null;
}

// A valid fake payment; pass fields to change for one test.
function taco(changes = {}) {
  return { type: "expense", name: "Taco", amount_minor: 8000, currency: "INR", payment_date: "2026-11-27", ...changes };
}

async function insertPayment(db, payment) {
  const columns = Object.keys(payment);
  const sql = `INSERT INTO payments (${columns.join(", ")}) VALUES (${columns.map(() => "?").join(", ")})`;
  return db.runAsync(sql, Object.values(payment));
}

// --- Upgrading the database ---

test("a new database gets every change and ends at the latest version", async () => {
  const db = await openMemoryDatabase();

  const result = await migrate(db);

  expect(result).toEqual({ before: 0, after: LATEST });
  expect(await version(db)).toBe(LATEST);
  expect(await tableExists(db, "payments")).toBe(true);
});

test("opening the app again applies nothing twice and keeps the data", async () => {
  const db = await openMemoryDatabase();
  await migrate(db);
  await insertPayment(db, taco());

  const result = await migrate(db);

  expect(result).toEqual({ before: LATEST, after: LATEST });
  expect((await db.getFirstAsync("SELECT COUNT(*) AS n FROM payments")).n).toBe(1);
});

test("a change that fails is completely undone", async () => {
  const db = await openMemoryDatabase();
  const migrations = [
    { version: 1, sql: "CREATE TABLE first (id INTEGER);" },
    { version: 2, sql: "CREATE TABLE second (id INTEGER); INSERT INTO missing_table VALUES (1);" },
  ];

  await expect(migrate(db, migrations)).rejects.toThrow();

  expect(await version(db)).toBe(1); // stayed at the last change that worked
  expect(await tableExists(db, "first")).toBe(true);
  expect(await tableExists(db, "second")).toBe(false); // half of change 2 was undone too
});

test("a database from a newer app is refused, not changed", async () => {
  const db = await openMemoryDatabase();
  await db.execAsync(`PRAGMA user_version = ${LATEST + 1}`);

  await expect(migrate(db)).rejects.toThrow(DatabaseTooNewError);
  expect(await version(db)).toBe(LATEST + 1);
});

test("changes are numbered 1, 2, 3... with no gaps", () => {
  expect(MIGRATIONS.map((m) => m.version)).toEqual(MIGRATIONS.map((_, i) => i + 1));
});

// --- The database's own rules for payments ---

test("a valid payment is saved, with the Germany fields empty", async () => {
  const db = await openMemoryDatabase();
  await migrate(db);

  await insertPayment(db, taco());

  const saved = await db.getFirstAsync("SELECT * FROM payments");
  expect(saved.amount_minor).toBe(8000);
  expect(saved.currency).toBe("INR");
  expect(saved.tax_tag).toBeNull();
  expect(saved.receipt_path).toBeNull();
});

test.each([
  ["an amount of 0", { amount_minor: 0 }],
  ["a negative amount", { amount_minor: -500 }],
  ["a type other than income or expense", { type: "transfer" }],
  ["a missing currency", { currency: null }],
  ["an empty name", { name: "   " }],
  ["an amount that isn't whole paise", { amount_minor: 12.5 }],
  ["a date that doesn't exist", { payment_date: "2026-02-30" }],
  ["a date written another way", { payment_date: "27/11/2026" }],
])("the database refuses %s", async (_, changes) => {
  const db = await openMemoryDatabase();
  await migrate(db);

  await expect(insertPayment(db, taco(changes))).rejects.toThrow();
});
