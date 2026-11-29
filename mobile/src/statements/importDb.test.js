/** @jest-environment node */
import { openMemoryDatabase } from "../db/memoryDatabase";
import { migrate } from "../db/migrate";
import { addPayment } from "../payments/paymentsDb";
import { getRememberedColumns, rememberColumns, saveImported, sortForReview } from "./importDb";
import { findTable, guessColumns, readPayments } from "./readStatement";

const STATEMENT = [
  "Date,Narration,Withdrawal Amt.,Deposit Amt.",
  "01/11/2026,STIPEND NOV,,15000.00",
  "02/11/2026,UPI-SWIGGY,348.00,",
  "02/11/2026,UPI-SWIGGY,348.00,",
  "05/11/2026,NETFLIX,199.00,",
].join("\n");

async function newDatabase() {
  const db = await openMemoryDatabase();
  await migrate(db);
  return db;
}

function paymentsOf(text) {
  const table = findTable(text);
  return readPayments(table.rows, guessColumns(table.header)).payments;
}

function typedIn(changes) {
  return {
    type: "expense", name: "Typed in", amount_minor: 34800, currency: "INR", payment_date: "2026-11-02",
    note: null, category_id: null, payment_method_id: null, tags: [], ...changes,
  };
}

async function allPayments(db) {
  return db.getAllAsync("SELECT name, type, amount_minor, payment_date, note, import_key FROM payments ORDER BY id");
}

test("a new statement's payments are all new, and importing saves every one with its fingerprint", async () => {
  const db = await newDatabase();
  const payments = paymentsOf(STATEMENT);

  const sorted = await sortForReview(db, payments, "INR");
  expect(sorted.fresh).toHaveLength(4);
  expect(sorted.maybe).toEqual([]);
  expect(sorted.already).toEqual([]);

  expect(await saveImported(db, sorted.fresh, "INR")).toBe(4);
  const saved = await allPayments(db);
  expect(saved[0]).toEqual({
    name: "STIPEND NOV", type: "income", amount_minor: 1500000, payment_date: "2026-11-01", note: null,
    import_key: "2026-11-01|income|1500000|stipend nov|1",
  });
});

test("importing the same statement again finds everything already imported and adds nothing", async () => {
  const db = await newDatabase();
  await saveImported(db, paymentsOf(STATEMENT), "INR");

  const again = await sortForReview(db, paymentsOf(STATEMENT), "INR");

  expect(again.fresh).toEqual([]);
  expect(again.already).toHaveLength(4);
  expect(await saveImported(db, paymentsOf(STATEMENT), "INR")).toBe(0); // even if asked to
  expect(await allPayments(db)).toHaveLength(4);
});

test("a longer statement that overlaps an earlier one only brings the new rows", async () => {
  const db = await newDatabase();
  await saveImported(db, paymentsOf(STATEMENT), "INR");

  const longer = `${STATEMENT}\n20/11/2026,UPI-ZOMATO,273.50,`;
  const sorted = await sortForReview(db, paymentsOf(longer), "INR");

  expect(sorted.fresh.map((p) => p.name)).toEqual(["UPI-ZOMATO"]);
  expect(sorted.already).toHaveLength(4);
});

test("a row like a payment typed in by hand (same amount, a day apart at most) is marked 'maybe' and matched only once", async () => {
  const db = await newDatabase();
  await addPayment(db, typedIn({ name: "Swiggy order", payment_date: "2026-11-01" })); // a day before the statement

  const sorted = await sortForReview(db, paymentsOf(STATEMENT), "INR");

  // Two Swiggy rows on 2 Nov, one typed-in Swiggy: only one row is "maybe".
  expect(sorted.maybe).toHaveLength(1);
  expect(sorted.maybe[0].match).toEqual({ name: "Swiggy order", date: "2026-11-01" });
  expect(sorted.fresh.map((p) => p.name)).toEqual(["STIPEND NOV", "UPI-SWIGGY", "NETFLIX"]);
});

test("payments more than a day apart, of another amount, or the other way (in vs out) aren't 'maybe'", async () => {
  const db = await newDatabase();
  await addPayment(db, typedIn({ payment_date: "2026-10-30" })); // 3 days before
  await addPayment(db, typedIn({ amount_minor: 34900 })); // another amount
  await addPayment(db, typedIn({ type: "income", category_id: null })); // money in, not out

  const sorted = await sortForReview(db, paymentsOf(STATEMENT), "INR");

  expect(sorted.maybe).toEqual([]);
});

test("a long description is kept whole in the note when the name has to be cut", async () => {
  const db = await newDatabase();
  const long = `UPI/DR/412345678901/${"SWIGGY BENGALURU ".repeat(8)}`;
  const payments = paymentsOf(`Date,Narration,Withdrawal,Deposit\n03/11/2026,${long},60,`);

  await saveImported(db, payments, "INR");

  const [saved] = await allPayments(db);
  expect(saved.name).toHaveLength(100);
  expect(saved.note).toBe(long.trim());
});

test("importing is all or nothing: if one payment is refused, none are saved", async () => {
  const db = await newDatabase();
  const payments = paymentsOf(STATEMENT);
  payments[2] = { ...payments[2], amount: 12.5 }; // not whole paise: the database refuses it

  await expect(saveImported(db, payments, "INR")).rejects.toThrow();
  expect(await allPayments(db)).toEqual([]);
});

test("the matched columns are remembered for files with the same column names", async () => {
  const db = await newDatabase();
  const table = findTable(STATEMENT);
  expect(await getRememberedColumns(db, table.signature)).toBeNull();

  const columns = { ...guessColumns(table.header), description: 1 };
  await rememberColumns(db, table.signature, columns);

  expect(await getRememberedColumns(db, table.signature)).toEqual(columns);
  expect(await getRememberedColumns(db, "other|columns")).toBeNull();
});

test("a payment that came from an import never makes a new statement row 'maybe'", async () => {
  const db = await newDatabase();
  await saveImported(db, paymentsOf(STATEMENT), "INR"); // includes UPI-SWIGGY 348.00 on 2 Nov

  // Another statement (say, a second account) with a different payment of the same amount that day.
  const other = paymentsOf("Date,Narration,Withdrawal Amt.,Deposit Amt.\n02/11/2026,CARD-DOMINOS,348.00,");
  const sorted = await sortForReview(db, other, "INR");

  expect(sorted.maybe).toEqual([]);
  expect(sorted.fresh.map((p) => p.name)).toEqual(["CARD-DOMINOS"]);
});

test("a statement row's time is saved with the payment", async () => {
  const db = await newDatabase();
  await saveImported(db, paymentsOf("Date,Narration,Withdrawal,Deposit\n29/11/2026 10:32:11,UPI-CHAI,60.00,"), "INR");
  expect((await db.getFirstAsync("SELECT payment_time FROM payments")).payment_time).toBe("10:32");
});

test("with the sorting rules, an imported payment gets its category, method and a clean name", async () => {
  const db = await newDatabase();
  const { applyRules } = require("../rules/rules");
  const { listRules } = require("../rules/rulesDb");
  const rules = await listRules(db);
  const sorted = paymentsOf(STATEMENT).map((payment) => applyRules(payment, rules));

  await saveImported(db, sorted, "INR");

  const netflix = await db.getFirstAsync(
    `SELECT p.name, p.note, c.name AS category, m.name AS method FROM payments p
     LEFT JOIN categories c ON c.id = p.category_id LEFT JOIN payment_methods m ON m.id = p.payment_method_id
     WHERE p.name = 'Netflix'`
  );
  expect(netflix).toEqual({ name: "Netflix", note: "NETFLIX", category: "Video streaming", method: null });
  const swiggy = await db.getFirstAsync(
    `SELECT p.name, p.note, c.name AS category, m.name AS method FROM payments p
     LEFT JOIN categories c ON c.id = p.category_id LEFT JOIN payment_methods m ON m.id = p.payment_method_id
     WHERE p.name = 'Swiggy'`
  );
  expect(swiggy).toEqual({ name: "Swiggy", note: "UPI-SWIGGY", category: "Food delivery", method: "UPI" });
});
