/** @jest-environment node */
import { readFileSync } from "fs";
import { join } from "path";
import { setKeepAside } from "../allowance/allowanceDb";
import { addDays } from "../dates";
import { openMemoryDatabase } from "../db/memoryDatabase";
import { migrate } from "../db/migrate";
import { addPayment } from "../payments/paymentsDb";
import { loadSamplePayments } from "../payments/samplePayments";
import { backupFileName, makeBackup, openBackup, restoreBackup } from "./backup";
import {
  checkBackupData,
  countItems,
  getLastBackup,
  LATEST_VERSION,
  readBackupData,
  restoreBackupData,
  setLastBackup,
} from "./backupData";

const today = "2026-11-29";
const now = new Date("2026-11-29T10:42:00.000Z");
const fast = { scrypt: { N: 2 ** 10, r: 8, p: 1 } }; // a quicker lock for tests

async function newDatabase() {
  const db = await openMemoryDatabase();
  await migrate(db);
  return db;
}

/** A phone with the sample payments, repeating payments and a keep-aside amount. */
async function fullPhone() {
  const db = await newDatabase();
  await loadSamplePayments(db, today);
  await setKeepAside(db, "INR", 300000);
  return db;
}

/** Another phone with just one payment of its own. */
async function otherPhone() {
  const db = await newDatabase();
  await addPayment(db, {
    type: "expense", name: "Only on the new phone", amount_minor: 1000, currency: "INR",
    payment_date: today, note: null, category_id: null, payment_method_id: null, tags: [],
  });
  return db;
}

/** Backs up `from` and restores it onto `to`, through a real locked file. */
async function moveData(from, to, restoreDay = today) {
  const { fileText, createdAt } = await makeBackup(from, "correct horse", now, fast);
  const data = await openBackup(fileText, "correct horse");
  await restoreBackup(to, data, createdAt, restoreDay);
  return createdAt;
}

async function expectUnchanged(db, change) {
  const before = await readBackupData(db);
  await expect(change()).rejects.toThrow();
  expect(await readBackupData(db)).toEqual(before);
}

// --- Round trip ---

test("restoring a backup on another phone gives it exactly the same data", async () => {
  const oldPhone = await fullPhone();
  const newPhone = await otherPhone();

  const createdAt = await moveData(oldPhone, newPhone);

  const original = await readBackupData(oldPhone);
  const restored = await readBackupData(newPhone);
  for (const table of Object.keys(original.tables)) {
    if (table === "settings") continue; // checked below: it also has the new "last backup"
    expect(restored.tables[table]).toEqual(original.tables[table]);
  }
  expect(restored.tables.settings).toEqual(
    [...original.tables.settings, { key: "last_backup_at", value: createdAt }].sort((a, b) => a.key.localeCompare(b.key))
  );
  // Including the things that are easy to lose: tags, paused and cancelled repeating payments,
  // the people you pay for, and what you told "Your money" you had.
  expect(restored.tables.payment_tags.length).toBeGreaterThan(0);
  expect(restored.tables.people.map((row) => row.name)).toEqual(["Mom", "Ravi"]);
  expect(restored.tables.balance_checks).toHaveLength(2);
  expect(restored.tables.payments.some((row) => row.person_id !== null && row.remind_on !== null)).toBe(true);
  expect(restored.tables.recurring_payments.map((row) => row.status)).toEqual(
    expect.arrayContaining(["active", "paused", "cancelled"])
  );
});

test("a restore replaces what was on the phone; it doesn't mix the two", async () => {
  const oldPhone = await fullPhone();
  const newPhone = await otherPhone();

  await moveData(oldPhone, newPhone);

  const names = (await readBackupData(newPhone)).tables.payments.map((row) => row.name);
  expect(names).not.toContain("Only on the new phone");
  expect(countItems(await readBackupData(newPhone))).toEqual(countItems(await readBackupData(oldPhone)));
});

test("restoring the same backup twice gives the same result as once", async () => {
  const oldPhone = await fullPhone();
  const newPhone = await otherPhone();

  await moveData(oldPhone, newPhone);
  const once = await readBackupData(newPhone);
  await moveData(oldPhone, newPhone);

  expect(await readBackupData(newPhone)).toEqual(once);
});

test("payments added after a restore get new numbers (ids), never a restored one's", async () => {
  const oldPhone = await fullPhone();
  const newPhone = await newDatabase();
  await moveData(oldPhone, newPhone);
  const highest = Math.max(...(await readBackupData(newPhone)).tables.payments.map((row) => row.id));

  const id = await addPayment(newPhone, {
    type: "expense", name: "After the restore", amount_minor: 500, currency: "INR",
    payment_date: today, note: null, category_id: null, payment_method_id: null, tags: [],
  });

  expect(id).toBeGreaterThan(highest);
});

test("repeating payments that came due since the backup are added after restoring", async () => {
  const oldPhone = await fullPhone();
  const newPhone = await newDatabase();
  const before = countItems(await readBackupData(oldPhone)).payments;

  await moveData(oldPhone, newPhone, addDays(today, 40));

  expect(countItems(await readBackupData(newPhone)).payments).toBeGreaterThan(before);
});

test("after a restore, the last backup date is when that backup was made", async () => {
  const newPhone = await newDatabase();
  expect(await getLastBackup(newPhone)).toBeNull();

  const createdAt = await moveData(await fullPhone(), newPhone);

  expect(await getLastBackup(newPhone)).toBe(createdAt);
});

// --- All or nothing ---

test("if one row is refused halfway, nothing on the phone changes", async () => {
  const phone = await otherPhone();
  const data = await readBackupData(await fullPhone());
  data.tables.payments[5].amount_minor = 12.5; // money must be whole paise

  await expectUnchanged(phone, () => restoreBackupData(phone, data, now.toISOString()));
});

test("a payment pointing to a category that isn't in the backup is refused, and nothing changes", async () => {
  const phone = await otherPhone();
  const data = await readBackupData(await fullPhone());
  data.tables.payments[0].category_id = 99999;

  await expectUnchanged(phone, () => restoreBackupData(phone, data, now.toISOString()));
});

// --- Versions ---

test("a backup from a newer app version is refused, and nothing changes", async () => {
  const phone = await otherPhone();
  const data = await readBackupData(await fullPhone());
  data.version = LATEST_VERSION + 1;

  expect(() => checkBackupData(data)).toThrow("Update the app first");
  await expectUnchanged(phone, () => restoreBackupData(phone, data, now.toISOString()));
});

test("a backup from an older app version still restores; newer columns get their defaults", async () => {
  const phone = await newDatabase();
  await setKeepAside(phone, "INR", 500000);
  // What an app at database version 4 would have saved: no repeating payments yet (they
  // came in version 5), so payments have no recurring_payment_id; no settings (version 6).
  const data = await readBackupData(await fullPhone());
  data.version = 4;
  delete data.tables.recurring_payments;
  delete data.tables.settings;
  data.tables.payments = data.tables.payments.map(({ recurring_payment_id, ...row }) => row);

  await restoreBackupData(phone, data, now.toISOString());

  const restored = await readBackupData(phone);
  expect(restored.tables.payments).toHaveLength(data.tables.payments.length);
  expect(restored.tables.payments.every((row) => row.recurring_payment_id === null)).toBe(true);
  // The settings table wasn't in the backup, so the phone's own settings stay.
  expect(restored.tables.settings).toContainEqual({ key: "keep_aside:INR", value: "500000" });
});

// --- Damaged or made-up data ---

test.each([
  ["no version", (data) => delete data.version],
  ["a version written as text", (data) => (data.version = "6")],
  ["no tables", (data) => delete data.tables],
  ["a table this app doesn't have", (data) => (data.tables.passwords = [])],
  ["a table that isn't a list", (data) => (data.tables.payments = {})],
  ["a row that isn't a record", (data) => (data.tables.payments[0] = "Swiggy")],
  ["a value that's a list", (data) => (data.tables.payments[0].note = ["a", "b"])],
  ["a value that's true/false", (data) => (data.tables.payments[0].note = true)],
])("backup data with %s is refused as damaged", async (_, damage) => {
  const data = await readBackupData(await fullPhone());
  damage(data);
  expect(() => checkBackupData(data)).toThrow("This backup file is damaged.");
});

test("names in the file that aren't real columns are ignored, so a file can't run its own SQL", async () => {
  const phone = await newDatabase();
  const data = await readBackupData(await fullPhone());
  data.tables.payments[0]["name) VALUES ('x'); DROP TABLE payments; --"] = "sneaky";

  await restoreBackupData(phone, data, now.toISOString());

  expect((await readBackupData(phone)).tables.payments).toHaveLength(data.tables.payments.length);
});

// --- Small things ---

test("the file is named after the phone's own day and time, so same-day backups differ", () => {
  expect(backupFileName(new Date(2026, 10, 29, 23, 30))).toBe("finance-backup-2026-11-29-2330.fmbackup");
  expect(backupFileName(new Date(2026, 10, 29, 9, 5))).toBe("finance-backup-2026-11-29-0905.fmbackup");
});

test("a wrong password opens nothing", async () => {
  const { fileText } = await makeBackup(await fullPhone(), "correct horse", now, fast);
  await expect(openBackup(fileText, "wrong horse")).rejects.toThrow("Wrong password");
});

test("the last backup date can be saved and read back", async () => {
  const db = await newDatabase();
  await setLastBackup(db, "2026-11-01T08:00:00.000Z");
  await setLastBackup(db, "2026-11-29T10:42:00.000Z");
  expect(await getLastBackup(db)).toBe("2026-11-29T10:42:00.000Z");
});

// --- A real file made by this version of the app ---

test("the sample backup file in test-files still opens and restores", async () => {
  // Made on 29 Nov 2026 from the fake sample payments (see test-files/README.md). If a later
  // change can't read it any more, people's real backups from today wouldn't open either.
  const fileText = readFileSync(join(__dirname, "../../test-files/sample-backup.fmbackup"), "utf8");
  const phone = await newDatabase();

  const data = await openBackup(fileText, "sample-backup-2026");
  await restoreBackup(phone, data, "2026-11-29T09:30:00.000Z", today);

  const restored = await readBackupData(phone);
  expect(countItems(restored)).toMatchObject({ recurring: 10, methods: 8 });
  expect(restored.tables.payments.some((row) => row.name === "Swiggy order")).toBe(true);
  expect(restored.tables.settings).toContainEqual({ key: "keep_aside:INR", value: "200000" });
});
