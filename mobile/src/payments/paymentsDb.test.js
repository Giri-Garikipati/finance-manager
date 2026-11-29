/** @jest-environment node */
import { openMemoryDatabase } from "../db/memoryDatabase";
import { migrate } from "../db/migrate";
import { addPayment, countPayments, deleteAllPayments } from "./paymentsDb";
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
