/** @jest-environment node */
import { openMemoryDatabase } from "../db/memoryDatabase";
import { migrate } from "../db/migrate";
import {
  addPayment,
  countPayments,
  deleteAllPayments,
  deletePayment,
  getPayment,
  listPayments,
  updatePayment,
} from "./paymentsDb";
import { loadSamplePayments, samplePayments } from "./samplePayments";

const TODAY = "2026-11-29";

async function newDatabase() {
  const db = await openMemoryDatabase();
  await migrate(db);
  return db;
}

const swiggy = {
  type: "expense",
  name: "Swiggy order",
  amount_minor: 24950,
  currency: "INR",
  payment_date: "2026-11-27",
  note: null,
};

test("a saved payment comes back exactly as it was saved", async () => {
  const db = await newDatabase();

  const id = await addPayment(db, swiggy);

  const saved = await db.getFirstAsync(
    "SELECT type, name, amount_minor, currency, payment_date, note FROM payments WHERE id = ?",
    [id]
  );
  expect(saved).toEqual(swiggy);
});

test("each payment gets its own id, and the count goes up", async () => {
  const db = await newDatabase();

  const first = await addPayment(db, swiggy);
  const second = await addPayment(db, { ...swiggy, name: "Zomato order" });

  expect(second).not.toBe(first);
  expect(await countPayments(db)).toBe(2);
});

test("deleting all payments empties the table", async () => {
  const db = await newDatabase();
  await addPayment(db, swiggy);

  await deleteAllPayments(db);

  expect(await countPayments(db)).toBe(0);
});

// --- The preview's sample data ---

test("every sample payment passes the database's own rules", async () => {
  const db = await newDatabase();

  const added = await loadSamplePayments(db, TODAY);

  expect(added).toBe(samplePayments(TODAY).length);
  expect(await countPayments(db)).toBe(added);
});

test("sample payments cover about three months up to today, never the future", () => {
  const dates = samplePayments(TODAY).map((payment) => payment.payment_date);
  expect(dates.every((date) => date <= TODAY)).toBe(true);
  expect(dates).toContain(TODAY);
  expect(dates.some((date) => date < "2026-09-15")).toBe(true);
});

test("sample payments include both income and expenses, all in rupees", () => {
  const payments = samplePayments(TODAY);
  expect(new Set(payments.map((payment) => payment.type))).toEqual(new Set(["income", "expense"]));
  expect(payments.every((payment) => payment.currency === "INR")).toBe(true);
});

// --- Listing a month, with search ---

/** The names of the payments listPayments finds, in the order it gives them. */
async function names(db, query) {
  return (await listPayments(db, query)).map((payment) => payment.name);
}

test("a month includes its first and last day, and nothing from the months around it", async () => {
  const db = await newDatabase();
  for (const [name, date] of [
    ["Last day of January", "2028-01-31"],
    ["First of February", "2028-02-01"],
    ["Leap day", "2028-02-29"],
    ["First of March", "2028-03-01"],
  ]) {
    await addPayment(db, { ...swiggy, name, payment_date: date });
  }

  expect(await names(db, { month: "2028-02" })).toEqual(["Leap day", "First of February"]);
});

test("December and January are kept apart across the new year", async () => {
  const db = await newDatabase();
  await addPayment(db, { ...swiggy, name: "New Year's Eve", payment_date: "2026-12-31" });
  await addPayment(db, { ...swiggy, name: "New Year's Day", payment_date: "2027-01-01" });

  expect(await names(db, { month: "2026-12" })).toEqual(["New Year's Eve"]);
  expect(await names(db, { month: "2027-01" })).toEqual(["New Year's Day"]);
});

test("newest day first; on the same day, the one added last first", async () => {
  const db = await newDatabase();
  await addPayment(db, { ...swiggy, name: "Older", payment_date: "2026-11-20" });
  await addPayment(db, { ...swiggy, name: "Morning", payment_date: "2026-11-27" });
  await addPayment(db, { ...swiggy, name: "Evening", payment_date: "2026-11-27" });

  expect(await names(db, { month: "2026-11" })).toEqual(["Evening", "Morning", "Older"]);
});

test("search ignores upper and lower case, and looks in notes too", async () => {
  const db = await newDatabase();
  await addPayment(db, { ...swiggy, name: "Swiggy order" });
  await addPayment(db, { ...swiggy, name: "Dinner", note: "via SWIGGY" });
  await addPayment(db, { ...swiggy, name: "Metro card" });

  expect(await names(db, { month: "2026-11", search: "swig" })).toEqual(["Dinner", "Swiggy order"]);
});

test("an empty search (or only spaces) shows everything", async () => {
  const db = await newDatabase();
  await addPayment(db, swiggy);
  await addPayment(db, { ...swiggy, name: "Metro card" });

  expect(await names(db, { month: "2026-11", search: "   " })).toHaveLength(2);
});

test.each([
  ["%", "50% off deal"],
  ["_", "file_name"],
  ["\\", "Notes in C:\\college"],
])("a typed %j is searched for as itself, not as a wildcard", async (search, match) => {
  const db = await newDatabase();
  await addPayment(db, { ...swiggy, name: match });
  await addPayment(db, { ...swiggy, name: "Metro card" });

  expect(await names(db, { month: "2026-11", search })).toEqual([match]);
});

// --- Getting, changing and deleting one payment ---

test("one payment can be fetched by its id; a missing one gives null", async () => {
  const db = await newDatabase();
  const id = await addPayment(db, swiggy);

  expect(await getPayment(db, id)).toEqual({ id, ...swiggy });
  expect(await getPayment(db, id + 100)).toBeNull();
});

test("changing a payment updates it and its last-changed time, and nothing else", async () => {
  const db = await newDatabase();
  const id = await addPayment(db, swiggy);
  const otherId = await addPayment(db, { ...swiggy, name: "Metro card" });
  // Pretend both were last changed long ago, so a new time is easy to spot.
  await db.runAsync("UPDATE payments SET updated_at = '2020-01-01 00:00:00'");

  const changed = await updatePayment(db, id, { ...swiggy, name: "Zomato order", amount_minor: 31500, note: "Late" });

  expect(changed).toBe(true);
  expect(await getPayment(db, id)).toEqual({ id, ...swiggy, name: "Zomato order", amount_minor: 31500, note: "Late" });
  const times = await db.getAllAsync("SELECT id, updated_at FROM payments ORDER BY id");
  expect(times[0].updated_at > "2020-01-01 00:00:00").toBe(true);
  expect(times[1]).toEqual({ id: otherId, updated_at: "2020-01-01 00:00:00" });
});

test("changing a payment that doesn't exist changes nothing", async () => {
  const db = await newDatabase();

  expect(await updatePayment(db, 999, swiggy)).toBe(false);
  expect(await countPayments(db)).toBe(0);
});

test("deleting a payment removes only that one", async () => {
  const db = await newDatabase();
  const id = await addPayment(db, swiggy);
  await addPayment(db, { ...swiggy, name: "Metro card" });

  expect(await deletePayment(db, id)).toBe(true);
  expect(await names(db, { month: "2026-11" })).toEqual(["Metro card"]);
  expect(await deletePayment(db, id)).toBe(false); // already gone
});