/** @jest-environment node */
import { openMemoryDatabase } from "../db/memoryDatabase";
import { migrate } from "../db/migrate";
import { addPayment } from "../payments/paymentsDb";
import { byCategory, currenciesIn, monthSummary } from "./dashboardDb";
import { groupByMain, percent, savingsRate } from "./numbers";

async function newDatabase() {
  const db = await openMemoryDatabase();
  await migrate(db);
  return db;
}

async function categoryId(db, name, parentName = null) {
  const row = parentName
    ? await db.getFirstAsync(
        "SELECT c.id FROM categories c JOIN categories p ON p.id = c.parent_id WHERE c.name = ? AND p.name = ?",
        [name, parentName]
      )
    : await db.getFirstAsync("SELECT id FROM categories WHERE name = ? AND parent_id IS NULL", [name]);
  return row.id;
}

function payment(changes = {}) {
  return {
    type: "expense",
    name: "Payment",
    amount_minor: 10000,
    currency: "INR",
    payment_date: "2026-11-15",
    note: null,
    ...changes,
  };
}

// --- Percent and savings rate ---

test.each([
  [1, 3, 33],
  [2, 3, 67],
  [1, 2, 50],
  [1, 200, 1], // 0.5 rounds up
  [1, 201, 0], // 0.497 rounds down
  [0, 10, 0],
  [-1, 3, -33], // a loss stays negative
  [5, 0, null], // a percent of nothing
  [5, -10, null],
])("%i is %p%% of %i", (part, whole, result) => {
  expect(percent(part, whole)).toBe(result);
});

test("savings rate: the share of what came in that you kept", () => {
  expect(savingsRate(69000, 100000)).toBe(31);
  expect(savingsRate(120000, 100000)).toBe(-20); // spent more than came in
  expect(savingsRate(5000, 0)).toBeNull(); // no income this month
  expect(savingsRate(100000, 100000)).toBe(0); // spent exactly what came in
});

// --- Grouping sub-categories into main ones ---

const categories = [
  { id: 1, parent_id: null, name: "Food & dining" },
  { id: 2, parent_id: 1, name: "Groceries" },
  { id: 3, parent_id: 1, name: "Food delivery" },
  { id: 10, parent_id: null, name: "Transport" },
  { id: 11, parent_id: 10, name: "Metro & bus" },
];

test("sub-categories count in their main category; money on the main one itself is kept apart", () => {
  const result = groupByMain(
    [
      { category_id: 1, total: 4500 }, // straight on Food & dining
      { category_id: 2, total: 1100 },
      { category_id: 3, total: 1200 },
      { category_id: 11, total: 500 },
    ],
    categories
  );

  expect(result.total).toBe(7300);
  expect(result.mains).toEqual([
    {
      id: 1,
      name: "Food & dining",
      total: 6800,
      direct: 4500,
      share: 93,
      subs: [
        { id: 3, name: "Food delivery", total: 1200 },
        { id: 2, name: "Groceries", total: 1100 },
      ],
    },
    { id: 10, name: "Transport", total: 500, direct: 0, share: 7, subs: [{ id: 11, name: "Metro & bus", total: 500 }] },
  ]);
});

test("payments with no category, or a category that no longer exists, are Uncategorised", () => {
  const result = groupByMain(
    [
      { category_id: null, total: 300 },
      { category_id: 999, total: 200 },
    ],
    categories
  );

  expect(result.mains).toEqual([{ id: null, name: "Uncategorised", total: 500, direct: 500, share: 100, subs: [] }]);
});

test("nothing spent means no categories and a total of 0", () => {
  expect(groupByMain([], categories)).toEqual({ total: 0, mains: [] });
});

// --- Asking the database ---

test("a month's summary adds up spent and received, with counts, in one currency", async () => {
  const db = await newDatabase();
  await addPayment(db, payment({ amount_minor: 24950 }));
  await addPayment(db, payment({ amount_minor: 6000 }));
  await addPayment(db, payment({ type: "income", amount_minor: 1500000 }));
  await addPayment(db, payment({ amount_minor: 999, currency: "EUR" })); // another currency
  await addPayment(db, payment({ amount_minor: 50000, payment_date: "2026-10-31" })); // another month

  expect(await monthSummary(db, "2026-11", "INR")).toEqual({
    spent: 30950,
    received: 1500000,
    saved: 1469050,
    savingsRate: 98,
    paymentsOut: 2,
    paymentsIn: 1,
  });
});

test("an empty month is all zeros, with no savings rate", async () => {
  const db = await newDatabase();

  expect(await monthSummary(db, "2026-11", "INR")).toEqual({
    spent: 0,
    received: 0,
    saved: 0,
    savingsRate: null,
    paymentsOut: 0,
    paymentsIn: 0,
  });
});

test("the currencies used in a month are listed", async () => {
  const db = await newDatabase();
  await addPayment(db, payment());
  await addPayment(db, payment({ currency: "EUR" }));
  await addPayment(db, payment({ currency: "USD", payment_date: "2026-10-01" }));

  expect(await currenciesIn(db, "2026-11")).toEqual(["EUR", "INR"]);
});

test("spending by category comes from the database grouped into main categories", async () => {
  const db = await newDatabase();
  const food = await categoryId(db, "Food & dining");
  const delivery = await categoryId(db, "Food delivery", "Food & dining");
  await addPayment(db, payment({ amount_minor: 450000, category_id: food }));
  await addPayment(db, payment({ amount_minor: 34800, category_id: delivery }));
  await addPayment(db, payment({ amount_minor: 27350, category_id: delivery }));
  await addPayment(db, payment({ amount_minor: 8500 })); // no category
  await addPayment(db, payment({ type: "income", amount_minor: 1500000 })); // not spending

  const { total, mains } = await byCategory(db, "2026-11", "INR", "expense");

  expect(total).toBe(520650);
  expect(mains.map((main) => [main.name, main.total, main.direct])).toEqual([
    ["Food & dining", 512150, 450000],
    ["Uncategorised", 8500, 8500],
  ]);
  expect(mains[0].subs).toEqual([{ id: delivery, name: "Food delivery", total: 62150 }]);
});

test("income by category is counted separately from spending", async () => {
  const db = await newDatabase();
  await addPayment(db, payment({ type: "income", amount_minor: 1500000, category_id: await categoryId(db, "Money from home", "Income") }));
  await addPayment(db, payment({ amount_minor: 10000 }));

  const { total, mains } = await byCategory(db, "2026-11", "INR", "income");

  expect(total).toBe(1500000);
  expect(mains.map((main) => main.name)).toEqual(["Income"]);
});
