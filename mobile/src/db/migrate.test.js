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

// --- Change 2: categories ---

test("the starter list has 17 main categories and 93 sub-categories", async () => {
  const db = await openMemoryDatabase();
  await migrate(db);

  const main = await db.getFirstAsync("SELECT COUNT(*) AS n FROM categories WHERE parent_id IS NULL");
  const sub = await db.getFirstAsync("SELECT COUNT(*) AS n FROM categories WHERE parent_id IS NOT NULL");
  expect([main.n, sub.n]).toEqual([17, 93]);
});

test("only Income and its sub-categories are for income; every sub-category has its main category's type", async () => {
  const db = await openMemoryDatabase();
  await migrate(db);

  const income = await db.getAllAsync("SELECT name FROM categories WHERE type = 'income' AND parent_id IS NULL");
  expect(income).toEqual([{ name: "Income" }]);
  const mismatched = await db.getFirstAsync(
    "SELECT COUNT(*) AS n FROM categories sub JOIN categories main ON main.id = sub.parent_id WHERE sub.type <> main.type"
  );
  expect(mismatched.n).toBe(0);
});

test("upgrading from version 1 keeps every payment, which start Uncategorised", async () => {
  const db = await openMemoryDatabase();
  await migrate(db, MIGRATIONS.slice(0, 1)); // a phone still on version 1
  await insertPayment(db, taco());
  await insertPayment(db, taco({ name: "Metro card" }));

  const result = await migrate(db);

  expect(result).toEqual({ before: 1, after: LATEST });
  const payments = await db.getAllAsync("SELECT name, category_id FROM payments ORDER BY id");
  expect(payments).toEqual([
    { name: "Taco", category_id: null },
    { name: "Metro card", category_id: null },
  ]);
});

test("a main category with sub-categories can't be deleted, even by mistake in code", async () => {
  const db = await openMemoryDatabase();
  await migrate(db);

  await expect(db.runAsync("DELETE FROM categories WHERE name = 'Food & dining'")).rejects.toThrow();
});

test("deleting a category makes its payments Uncategorised instead of deleting them", async () => {
  const db = await openMemoryDatabase();
  await migrate(db);
  const { id } = await db.getFirstAsync("SELECT id FROM categories WHERE name = 'Street food'");
  await insertPayment(db, taco({ category_id: id }));

  await db.runAsync("DELETE FROM categories WHERE id = ?", [id]);

  expect(await db.getFirstAsync("SELECT name, category_id FROM payments")).toEqual({ name: "Taco", category_id: null });
});

test("a payment can't point at a category that doesn't exist", async () => {
  const db = await openMemoryDatabase();
  await migrate(db);

  await expect(insertPayment(db, taco({ category_id: 9999 }))).rejects.toThrow();
});
// --- Change 3: payment methods ---

test("the starter payment methods are added once", async () => {
  const db = await openMemoryDatabase();
  await migrate(db);

  const names = (await db.getAllAsync("SELECT name FROM payment_methods ORDER BY id")).map((row) => row.name);
  expect(names).toEqual(["Cash", "UPI", "Debit card", "Credit card", "Net banking", "Bank transfer", "Wallet", "Pay later"]);
});

test("upgrading from version 2 keeps every payment and its category, with no method yet", async () => {
  const db = await openMemoryDatabase();
  await migrate(db, MIGRATIONS.slice(0, 2)); // a phone still on version 2
  const { id: streetFood } = await db.getFirstAsync("SELECT id FROM categories WHERE name = 'Street food'");
  await insertPayment(db, taco({ category_id: streetFood }));

  await migrate(db);

  expect(await db.getFirstAsync("SELECT name, category_id, payment_method_id FROM payments")).toEqual({
    name: "Taco",
    category_id: streetFood,
    payment_method_id: null,
  });
});

test("deleting a payment method keeps its payments, with no method", async () => {
  const db = await openMemoryDatabase();
  await migrate(db);
  const { id: upi } = await db.getFirstAsync("SELECT id FROM payment_methods WHERE name = 'UPI'");
  await insertPayment(db, taco({ payment_method_id: upi }));

  await db.runAsync("DELETE FROM payment_methods WHERE id = ?", [upi]);

  expect(await db.getFirstAsync("SELECT name, payment_method_id FROM payments")).toEqual({ name: "Taco", payment_method_id: null });
});

test("the database refuses the same method name twice, whatever the capital letters", async () => {
  const db = await openMemoryDatabase();
  await migrate(db);

  await expect(db.runAsync("INSERT INTO payment_methods (name) VALUES ('upi')")).rejects.toThrow();
});
test("a payment can't point at a payment method that doesn't exist", async () => {
  const db = await openMemoryDatabase();
  await migrate(db);

  await expect(insertPayment(db, taco({ payment_method_id: 9999 }))).rejects.toThrow();
});
// --- Change 4: tags ---

async function addTag(db, paymentId, name) {
  const tag = await db.runAsync("INSERT INTO tags (name) VALUES (?)", [name]);
  await db.runAsync("INSERT INTO payment_tags (payment_id, tag_id) VALUES (?, ?)", [paymentId, tag.lastInsertRowId]);
  return tag.lastInsertRowId;
}

test("upgrading from version 3 keeps every payment, with no tags yet", async () => {
  const db = await openMemoryDatabase();
  await migrate(db, MIGRATIONS.slice(0, 3)); // a phone still on version 3
  await insertPayment(db, taco());

  await migrate(db);

  expect((await db.getFirstAsync("SELECT COUNT(*) AS n FROM payments")).n).toBe(1);
  expect((await db.getFirstAsync("SELECT COUNT(*) AS n FROM payment_tags")).n).toBe(0);
});

test("deleting a payment removes its tag links, but keeps the tag for other payments", async () => {
  const db = await openMemoryDatabase();
  await migrate(db);
  const { lastInsertRowId: paymentId } = await insertPayment(db, taco());
  await addTag(db, paymentId, "friends");

  await db.runAsync("DELETE FROM payments WHERE id = ?", [paymentId]);

  expect((await db.getFirstAsync("SELECT COUNT(*) AS n FROM payment_tags")).n).toBe(0);
  expect(await db.getAllAsync("SELECT name FROM tags")).toEqual([{ name: "friends" }]);
});

test("deleting a tag removes it from its payments, and keeps the payments", async () => {
  const db = await openMemoryDatabase();
  await migrate(db);
  const { lastInsertRowId: paymentId } = await insertPayment(db, taco());
  const tagId = await addTag(db, paymentId, "friends");

  await db.runAsync("DELETE FROM tags WHERE id = ?", [tagId]);

  expect((await db.getFirstAsync("SELECT COUNT(*) AS n FROM payment_tags")).n).toBe(0);
  expect((await db.getFirstAsync("SELECT COUNT(*) AS n FROM payments")).n).toBe(1);
});

test.each([
  ["a tag with capital letters", "Friends"],
  ["an empty tag", "   "],
  ["a tag over 30 characters", "a".repeat(31)],
])("the database refuses %s", async (_, name) => {
  const db = await openMemoryDatabase();
  await migrate(db);

  await expect(db.runAsync("INSERT INTO tags (name) VALUES (?)", [name])).rejects.toThrow();
});

test("the same tag can't be added to one payment twice", async () => {
  const db = await openMemoryDatabase();
  await migrate(db);
  const { lastInsertRowId: paymentId } = await insertPayment(db, taco());
  const tagId = await addTag(db, paymentId, "friends");

  await expect(
    db.runAsync("INSERT INTO payment_tags (payment_id, tag_id) VALUES (?, ?)", [paymentId, tagId])
  ).rejects.toThrow();
});
// --- Change 5: recurring payments ---

function netflix(changes = {}) {
  return {
    type: "expense", name: "Netflix", amount_minor: 19900, currency: "INR",
    frequency: "monthly", start_date: "2026-11-05", next_due_date: "2026-11-05", ...changes,
  };
}

async function insertRecurring(db, recurring) {
  const columns = Object.keys(recurring);
  const sql = `INSERT INTO recurring_payments (${columns.join(", ")}) VALUES (${columns.map(() => "?").join(", ")})`;
  return db.runAsync(sql, Object.values(recurring));
}

test("upgrading from version 4 keeps every payment, none of them recurring", async () => {
  const db = await openMemoryDatabase();
  await migrate(db, MIGRATIONS.slice(0, 4)); // a phone still on version 4
  await insertPayment(db, taco());

  await migrate(db);

  expect(await db.getFirstAsync("SELECT name, recurring_payment_id FROM payments")).toEqual({
    name: "Taco",
    recurring_payment_id: null,
  });
});

test("a new recurring payment starts active", async () => {
  const db = await openMemoryDatabase();
  await migrate(db);

  await insertRecurring(db, netflix());

  expect((await db.getFirstAsync("SELECT status FROM recurring_payments")).status).toBe("active");
});

test.each([
  ["a frequency it doesn't know", { frequency: "daily" }],
  ["a status it doesn't know", { status: "stopped" }],
  ["an end date before the start date", { end_date: "2026-11-01" }],
  ["a start date that doesn't exist", { start_date: "2026-02-30" }],
  ["an amount that isn't whole paise", { amount_minor: 199.5 }],
])("the database refuses a recurring payment with %s", async (_, changes) => {
  const db = await openMemoryDatabase();
  await migrate(db);

  await expect(insertRecurring(db, netflix(changes))).rejects.toThrow();
});

test("one recurring payment can add only one payment per date, while one-off payments never clash", async () => {
  const db = await openMemoryDatabase();
  await migrate(db);
  const { lastInsertRowId: id } = await insertRecurring(db, netflix());
  await insertPayment(db, taco({ recurring_payment_id: id, payment_date: "2026-11-05" }));

  await expect(insertPayment(db, taco({ recurring_payment_id: id, payment_date: "2026-11-05" }))).rejects.toThrow();
  await insertPayment(db, taco({ payment_date: "2026-11-05" }));
  await insertPayment(db, taco({ payment_date: "2026-11-05" }));
});

test("deleting a recurring payment keeps the payments it added", async () => {
  const db = await openMemoryDatabase();
  await migrate(db);
  const { lastInsertRowId: id } = await insertRecurring(db, netflix());
  await insertPayment(db, taco({ name: "Netflix", recurring_payment_id: id }));

  await db.runAsync("DELETE FROM recurring_payments WHERE id = ?", [id]);

  expect(await db.getFirstAsync("SELECT name, recurring_payment_id FROM payments")).toEqual({
    name: "Netflix",
    recurring_payment_id: null,
  });
});
// --- Change 6: settings ---

test("upgrading from version 5 keeps every payment and recurring payment", async () => {
  const db = await openMemoryDatabase();
  await migrate(db, MIGRATIONS.slice(0, 5)); // a phone still on version 5
  await insertPayment(db, taco());
  await insertRecurring(db, netflix());

  await migrate(db);

  expect((await db.getFirstAsync("SELECT COUNT(*) AS n FROM payments")).n).toBe(1);
  expect((await db.getFirstAsync("SELECT COUNT(*) AS n FROM recurring_payments")).n).toBe(1);
  expect((await db.getFirstAsync("SELECT COUNT(*) AS n FROM settings")).n).toBe(0);
});

test("a setting's name can only be used once", async () => {
  const db = await openMemoryDatabase();
  await migrate(db);
  await db.runAsync("INSERT INTO settings (key, value) VALUES ('keep_aside:INR', '300000')");

  await expect(db.runAsync("INSERT INTO settings (key, value) VALUES ('keep_aside:INR', '1')")).rejects.toThrow();
});
// --- Change 7: import fingerprints ---

test("upgrading from version 6 keeps every payment and setting; old payments have no fingerprint", async () => {
  const db = await openMemoryDatabase();
  await migrate(db, MIGRATIONS.slice(0, 6)); // a phone still on version 6
  await insertPayment(db, taco());
  await db.runAsync("INSERT INTO settings (key, value) VALUES ('keep_aside:INR', '300000')");

  await migrate(db);

  expect(await db.getFirstAsync("SELECT name, import_key FROM payments")).toEqual({ name: "Taco", import_key: null });
  expect((await db.getFirstAsync("SELECT COUNT(*) AS n FROM settings")).n).toBe(1);
});

test("two payments can't share an import fingerprint, but any number can have none", async () => {
  const db = await openMemoryDatabase();
  await migrate(db);
  await insertPayment(db, taco({ import_key: "2026-11-28|expense|34800|swiggy|1" }));

  await expect(insertPayment(db, taco({ import_key: "2026-11-28|expense|34800|swiggy|1" }))).rejects.toThrow();
  await insertPayment(db, taco({ import_key: "2026-11-28|expense|34800|swiggy|2" }));
  await insertPayment(db, taco());
  await insertPayment(db, taco());
});

// --- Change 8: a time on payments ---

test("upgrading from version 7 keeps every payment, which start with no time", async () => {
  const db = await openMemoryDatabase();
  await migrate(db, MIGRATIONS.slice(0, 7)); // a phone still on version 7
  await insertPayment(db, taco({ import_key: "2026-11-28|expense|8000|taco|1" }));

  await migrate(db);

  expect(await db.getFirstAsync("SELECT name, payment_time, import_key FROM payments")).toEqual({
    name: "Taco",
    payment_time: null,
    import_key: "2026-11-28|expense|8000|taco|1",
  });
});

test.each(["09:05", "00:00", "23:59", null])("the time %j is accepted", async (time) => {
  const db = await openMemoryDatabase();
  await migrate(db);
  await insertPayment(db, taco({ payment_time: time }));
});

test.each(["25:00", "24:00", "9:5", "9:05", "12:60", "noon", "14:05:00"])("the time %j is refused", async (time) => {
  const db = await openMemoryDatabase();
  await migrate(db);
  await expect(insertPayment(db, taco({ payment_time: time }))).rejects.toThrow();
});

// --- Change 10: payments for other people, and what you really have ---

test("upgrading from version 9 keeps every payment, none of them for someone else", async () => {
  const db = await openMemoryDatabase();
  await migrate(db, MIGRATIONS.slice(0, 9)); // a phone still on version 9
  await insertPayment(db, taco({ payment_time: "13:05" }));

  await migrate(db);

  expect(await db.getFirstAsync("SELECT name, payment_time, person_id, remind_on FROM payments")).toEqual({
    name: "Taco",
    payment_time: "13:05",
    person_id: null,
    remind_on: null,
  });
  expect((await db.getFirstAsync("SELECT COUNT(*) AS n FROM balance_checks")).n).toBe(0);
});

test("a person with payments can't be deleted, so their payments never become your own spending", async () => {
  const db = await openMemoryDatabase();
  await migrate(db);
  const mom = (await db.runAsync("INSERT INTO people (name) VALUES ('Mom')")).lastInsertRowId;
  const ravi = (await db.runAsync("INSERT INTO people (name) VALUES ('Ravi')")).lastInsertRowId;
  await insertPayment(db, taco({ person_id: mom, remind_on: "2026-11-30" }));

  await expect(db.runAsync("DELETE FROM people WHERE id = ?", [mom])).rejects.toThrow();
  await db.runAsync("DELETE FROM people WHERE id = ?", [ravi]); // no payments: fine
  expect((await db.getFirstAsync("SELECT COUNT(*) AS n FROM people")).n).toBe(1);
});

test("the same person can't be added twice, whatever the capital letters", async () => {
  const db = await openMemoryDatabase();
  await migrate(db);
  await db.runAsync("INSERT INTO people (name) VALUES ('Mom')");
  await expect(db.runAsync("INSERT INTO people (name) VALUES ('mom')")).rejects.toThrow();
});

test.each(["2026-02-30", "30/11/2026", "soon"])("the reminder date %j is refused", async (date) => {
  const db = await openMemoryDatabase();
  await migrate(db);
  await expect(insertPayment(db, taco({ remind_on: date }))).rejects.toThrow();
});

test("a balance check needs a real date and time, and can be below 0", async () => {
  const db = await openMemoryDatabase();
  await migrate(db);
  const check = (amount, date, time) =>
    db.runAsync("INSERT INTO balance_checks (currency, amount_minor, check_date, check_time) VALUES ('INR', ?, ?, ?)", [
      amount,
      date,
      time,
    ]);

  await check(2340000, "2026-12-06", "10:15");
  await check(-50000, "2026-12-07", "09:00"); // overdrawn
  await expect(check(100.5, "2026-12-06", "10:15")).rejects.toThrow(); // not whole paise
  await expect(check(100, "2026-12-32", "10:15")).rejects.toThrow();
  await expect(check(100, "2026-12-06", "25:00")).rejects.toThrow();
});
