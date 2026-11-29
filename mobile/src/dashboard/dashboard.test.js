/** @jest-environment node */
import { openMemoryDatabase } from "../db/memoryDatabase";
import { migrate } from "../db/migrate";
import { monthsUpTo } from "../dates";
import { addPayment } from "../payments/paymentsDb";
import { addRecurring, cancelRecurring } from "../recurring/recurringDb";
import { byCategory, byMethod, byTag, currenciesIn, monthSummary, subscriptionsTrend, trend } from "./dashboardDb";
import { compactMoney, groupByMain, percent, savingsRate } from "./numbers";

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

// --- Part B: trends, tags and methods ---

test.each([
  ["2027-01", 3, ["2026-11", "2026-12", "2027-01"]],
  ["2026-11", 1, ["2026-11"]],
])("the %i months up to %s", (month, count, months) => {
  expect(monthsUpTo(month, count)).toEqual(months);
});

test("the trend has every month, oldest first, with empty months as 0", async () => {
  const db = await newDatabase();
  await addPayment(db, payment({ payment_date: "2026-09-10", amount_minor: 30000 }));
  await addPayment(db, payment({ payment_date: "2026-11-10", amount_minor: 40000 }));
  await addPayment(db, payment({ payment_date: "2026-11-30", type: "income", amount_minor: 100000 }));
  await addPayment(db, payment({ payment_date: "2026-11-15", amount_minor: 999, currency: "EUR" }));
  await addPayment(db, payment({ payment_date: "2026-08-31", amount_minor: 77777 })); // before the window

  const months = await trend(db, "2026-11", "INR", 3);

  expect(months).toEqual([
    { month: "2026-09", spent: 30000, received: 0, saved: -30000, savingsRate: null },
    { month: "2026-10", spent: 0, received: 0, saved: 0, savingsRate: null },
    { month: "2026-11", spent: 40000, received: 100000, saved: 60000, savingsRate: 60 },
  ]);
});

test("the trend crosses into a new year", async () => {
  const db = await newDatabase();
  await addPayment(db, payment({ payment_date: "2026-12-31", amount_minor: 100 }));
  await addPayment(db, payment({ payment_date: "2027-01-01", amount_minor: 200 }));

  const months = await trend(db, "2027-01", "INR", 2);

  expect(months.map((m) => [m.month, m.spent])).toEqual([
    ["2026-12", 100],
    ["2027-01", 200],
  ]);
});

test("subscriptions per month count only payments added by recurring payments, cancelled ones too", async () => {
  const db = await newDatabase();
  const netflix = await addRecurring(
    db,
    { type: "expense", name: "Netflix", amount_minor: 19900, currency: "INR", frequency: "monthly", start_date: "2026-09-05" },
    "2026-11-29"
  );
  await cancelRecurring(db, netflix.id, "2026-11-29");
  await addPayment(db, payment({ name: "Swiggy order", payment_date: "2026-10-10", amount_minor: 34800 })); // one-off

  expect(await subscriptionsTrend(db, "2026-12", "INR", 4)).toEqual([
    { month: "2026-09", total: 19900 },
    { month: "2026-10", total: 19900 },
    { month: "2026-11", total: 19900 },
    { month: "2026-12", total: 0 }, // cancelled: nothing more
  ]);
});

test("tags: a payment with two tags counts in both; shares are of all spending", async () => {
  const db = await newDatabase();
  await addPayment(db, payment({ amount_minor: 52000, tags: ["friends", "weekend"] }));
  await addPayment(db, payment({ amount_minor: 34800, tags: ["friends"] }));
  await addPayment(db, payment({ amount_minor: 13200 })); // no tags
  await addPayment(db, payment({ type: "income", amount_minor: 99900, tags: ["friends"] })); // not spending

  expect(await byTag(db, "2026-11", "INR")).toEqual([
    { name: "friends", total: 86800, count: 2, share: 87 },
    { name: "weekend", total: 52000, count: 1, share: 52 },
  ]);
});

test("payment methods include Not recorded, and their shares add up to all spending", async () => {
  const db = await newDatabase();
  const upi = (await db.getFirstAsync("SELECT id FROM payment_methods WHERE name = 'UPI'")).id;
  await addPayment(db, payment({ amount_minor: 30000, payment_method_id: upi }));
  await addPayment(db, payment({ amount_minor: 10000, payment_method_id: upi }));
  await addPayment(db, payment({ amount_minor: 10000 }));

  expect(await byMethod(db, "2026-11", "INR")).toEqual([
    { name: "UPI", total: 40000, count: 2, share: 80 },
    { name: "Not recorded", total: 10000, count: 1, share: 20 },
  ]);
});

test("a month with no spending has no tags or methods", async () => {
  const db = await newDatabase();
  expect(await byTag(db, "2026-11", "INR")).toEqual([]);
  expect(await byMethod(db, "2026-11", "INR")).toEqual([]);
});
test.each([
  [150000, "INR", "₹150k"],
  [15000, "INR", "₹15k"],
  [1500, "INR", "₹1.5k"],
  [9999, "INR", "₹10k"], // labels round; the totals on screen never do
  [800, "INR", "₹800"],
  [0, "INR", "₹0"],
  [2400, "EUR", "€2.4k"],
])("the chart label for %i %s is %s", (amount, currency, label) => {
  expect(compactMoney(amount, currency)).toBe(label);
});