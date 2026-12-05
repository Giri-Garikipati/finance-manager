/** @jest-environment node */
import { openMemoryDatabase } from "../db/memoryDatabase";
import { migrate } from "../db/migrate";
import { addPayment } from "../payments/paymentsDb";
import { addRecurring, cancelRecurring, pauseRecurring } from "../recurring/recurringDb";
import {
  dailyAllowance,
  daysLeftInMonth,
  dueDatesUntil,
  monthParts,
  moneyThisMonth,
  parseBudget,
  parseKeepAside,
  stillDueThisMonth,
} from "./allowance";
import { addCheck } from "../yourMoney/yourMoneyDb";
import {
  allowanceInputs,
  getAddLeftover,
  getBudget,
  getKeepAside,
  setAddLeftover,
  setBudget,
  setKeepAside,
} from "./allowanceDb";

const TODAY = "2026-11-20";

async function newDatabase() {
  const db = await openMemoryDatabase();
  await migrate(db);
  return db;
}

function payment(changes = {}) {
  return { type: "expense", name: "Payment", amount_minor: 10000, currency: "INR", payment_date: TODAY, note: null, ...changes };
}

function recurring(changes = {}) {
  return {
    type: "expense",
    name: "Netflix",
    amount_minor: 19900,
    currency: "INR",
    frequency: "monthly",
    start_date: "2026-10-25",
    next_due_date: "2026-11-25",
    end_date: null,
    status: "active",
    ...changes,
  };
}

// --- Days left ---

test.each([
  ["2026-11-29", 2],
  ["2026-11-30", 1],
  ["2026-11-01", 30],
  ["2028-02-01", 29], // leap year
  ["2027-02-01", 28],
])("on %s there are %i days left, counting today", (today, days) => {
  expect(daysLeftInMonth(today)).toBe(days);
});

// --- Payments still to come this month ---

test.each([
  ["monthly, due once more", {}, ["2026-11-25"]],
  ["weekly, due every week", { frequency: "weekly", start_date: "2026-11-06", next_due_date: "2026-11-27" }, ["2026-11-27"]],
  ["weekly from today", { frequency: "weekly", start_date: "2026-11-06", next_due_date: "2026-11-21" }, ["2026-11-21", "2026-11-28"]],
  ["yearly, not this month", { frequency: "yearly", next_due_date: "2027-05-13" }, []],
  ["paused", { status: "paused" }, []],
  ["cancelled", { status: "cancelled" }, []],
  ["ending before its next date", { end_date: "2026-11-24" }, []],
])("%s", (_, changes, dates) => {
  expect(dueDatesUntil(recurring(changes), "2026-11-30")).toEqual(dates);
});

test("still-due amounts are added up per type and currency, with names", () => {
  const list = [
    recurring(),
    recurring({ name: "Gym", amount_minor: 120000, frequency: "weekly", start_date: "2026-11-06", next_due_date: "2026-11-21" }),
    recurring({ name: "Pocket money", type: "income", amount_minor: 1500000, next_due_date: "2026-11-30" }),
    recurring({ name: "Spotify DE", currency: "EUR", amount_minor: 1099 }),
  ];

  const bills = stillDueThisMonth(list, TODAY, "INR", "expense");

  expect(bills.total).toBe(19900 + 120000 * 2);
  expect(bills.items.map((item) => [item.name, item.total])).toEqual([
    ["Netflix", 19900],
    ["Gym", 240000],
  ]);
  expect(stillDueThisMonth(list, TODAY, "INR", "income").total).toBe(1500000);
});

// --- The per-day sum ---

const inputs = {
  received: 2000000,
  stillComing: 0,
  spentBeforeToday: 800000,
  stillDue: 19900,
  keepAside: 300000,
  spentToday: 30000,
  daysLeft: 11,
};

test("left for the month, divided by the days left, rounded down", () => {
  // 20,000 - 8,000 - 199 - 3,000 = 8,801 left; / 11 days = 800.0909...
  expect(dailyAllowance(inputs)).toEqual({ left: 880100, perDay: 80009, leftToday: 50009 });
});

test("money still coming this month counts", () => {
  expect(dailyAllowance({ ...inputs, stillComing: 110000 }).left).toBe(990100);
});

test("spending over today's amount gives a negative left-for-today", () => {
  expect(dailyAllowance({ ...inputs, spentToday: 100000 }).leftToday).toBe(-19991);
});

test("nothing left (or less) means 0 a day, never a negative amount", () => {
  const result = dailyAllowance({ ...inputs, spentBeforeToday: 2500000 });
  expect(result.left).toBe(-819900);
  expect(result.perDay).toBe(0);
  expect(result.leftToday).toBe(-30000);
});

test("on the last day of the month, everything left is for today", () => {
  expect(dailyAllowance({ ...inputs, daysLeft: 1 }).perDay).toBe(880100);
});

// --- The keep-aside amount ---

test.each([
  ["3000", 300000],
  ["3,000.50", 300050],
  ["", 0],
  ["0", 0],
  ["0.00", 0],
])("keep aside %j is %i paise", (text, amount) => {
  expect(parseKeepAside(text)).toEqual({ amount });
});

test.each(["abc", "-500", "12.345"])("keep aside %j is refused", (text) => {
  expect(parseKeepAside(text).error).toEqual(expect.any(String));
});

test("the keep-aside amount is saved per currency, and saving again replaces it", async () => {
  const db = await newDatabase();
  expect(await getKeepAside(db, "INR")).toBe(0);

  await setKeepAside(db, "INR", 300000);
  await setKeepAside(db, "INR", 500000);
  await setKeepAside(db, "EUR", 10000);

  expect(await getKeepAside(db, "INR")).toBe(500000);
  expect(await getKeepAside(db, "EUR")).toBe(10000);
});

// --- Asking the database ---

test("the month's payments are split into before today, today and later", async () => {
  const db = await newDatabase();
  await addPayment(db, payment({ type: "income", amount_minor: 1500000, payment_date: "2026-11-01" }));
  await addPayment(db, payment({ amount_minor: 450000, payment_date: "2026-11-02" }));
  await addPayment(db, payment({ amount_minor: 34800 })); // today
  await addPayment(db, payment({ amount_minor: 600000, payment_date: "2026-11-28" })); // added ahead
  await addPayment(db, payment({ type: "income", amount_minor: 200000, payment_date: "2026-11-25" })); // added ahead
  await addPayment(db, payment({ amount_minor: 99999, payment_date: "2026-10-31" })); // last month
  await addPayment(db, payment({ amount_minor: 1234, currency: "EUR" })); // another currency
  await setKeepAside(db, "INR", 300000);

  expect(await allowanceInputs(db, TODAY, "INR")).toEqual({
    budget: null, // none set: the month starts from money coming in
    received: 1500000,
    stillComing: 200000,
    spentBeforeToday: 450000,
    spentToday: 34800,
    stillDue: 600000,
    keepAside: 300000,
    daysLeft: 11,
    upcomingIncome: [],
    upcomingBills: [],
    addLeftover: false, // off until you choose it
    leftoverAvailable: 0, // you haven't told "Your money" what you have
    leftover: 0,
  });
});

test("recurring payments still due this month count; paused and cancelled ones don't", async () => {
  const db = await newDatabase();
  await addRecurring(db, recurring({ start_date: "2026-11-25" }), TODAY);
  const gym = await addRecurring(db, recurring({ name: "Gym", amount_minor: 120000, start_date: "2026-11-26" }), TODAY);
  const old = await addRecurring(db, recurring({ name: "Old app", start_date: "2026-11-27" }), TODAY);
  await addRecurring(db, recurring({ name: "Pocket money", type: "income", amount_minor: 1500000, start_date: "2026-11-30" }), TODAY);
  await pauseRecurring(db, gym.id, TODAY);
  await cancelRecurring(db, old.id, TODAY);

  const result = await allowanceInputs(db, TODAY, "INR");

  expect(result.stillDue).toBe(19900);
  expect(result.upcomingBills.map((item) => item.name)).toEqual(["Netflix"]);
  expect(result.stillComing).toBe(1500000);
  expect(result.upcomingIncome.map((item) => item.name)).toEqual(["Pocket money"]);
});

test("a recurring payment due today is already counted as spent today, not as still due", async () => {
  const db = await newDatabase();
  await addRecurring(db, recurring({ start_date: TODAY }), TODAY); // adds today's payment

  const result = await allowanceInputs(db, TODAY, "INR");

  expect(result.spentToday).toBe(19900);
  expect(result.stillDue).toBe(0);
});

test("spending more today doesn't change today's amount, only what's left of it", () => {
  const before = dailyAllowance(inputs);
  const after = dailyAllowance({ ...inputs, spentToday: inputs.spentToday + 50000 });

  expect(after.perDay).toBe(before.perDay);
  expect(after.leftToday).toBe(before.leftToday - 50000);
});
// --- A monthly budget you set ---

test("without a budget, the month's money is what came in plus what's still coming", () => {
  expect(moneyThisMonth({ ...inputs, stillComing: 150000 })).toBe(2150000);
});

test("with a budget, the month's money is the budget, whatever comes in", () => {
  expect(moneyThisMonth({ ...inputs, budget: 1200000 })).toBe(1200000);
  expect(moneyThisMonth({ ...inputs, budget: 1200000, received: 0, stillComing: 9900000 })).toBe(1200000);
});

test("with a budget, nothing is kept aside: the budget is already what you allow yourself", () => {
  // 12,000 - 8,000 spent - 199 due = 3,801 left (keep-aside 3,000 is ignored); / 11 days
  expect(dailyAllowance({ ...inputs, budget: 1200000 })).toEqual({ left: 380100, perDay: 34554, leftToday: 4554 });
});

test("the bar's pieces add up to the month's money", () => {
  const parts = monthParts(inputs);
  expect(parts).toEqual({ start: 2000000, spent: 800000, due: 19900, aside: 300000, today: 80009, later: 800091, over: 0 });
  expect(parts.spent + parts.due + parts.aside + parts.today + parts.later).toBe(parts.start);
});

test("when more is spent or due than the month's money, nothing is left for the days and 'over' says how much", () => {
  const parts = monthParts({ ...inputs, budget: 700000 });
  // 7,000 budget - 8,000 spent - 199 due = 1,199 over
  expect(parts).toMatchObject({ start: 700000, today: 0, later: 0, over: 119900 });
});

test("on the last day, today's piece is everything left and there are no other days", () => {
  expect(monthParts({ ...inputs, daysLeft: 1 })).toMatchObject({ today: 880100, later: 0 });
});

test.each([
  ["12000", 1200000],
  ["12,000", 1200000],
  ["8500.50", 850050],
  ["0500", 50000], // a leading 0 is still 500, not "no budget"
  ["0100.00", 10000],
])("budget %j is accepted", (text, amount) => {
  expect(parseBudget(text)).toEqual({ amount });
});

test.each(["", "   ", "0", "0.00"])("budget %j means no budget: the month starts from your income", (text) => {
  expect(parseBudget(text)).toEqual({ amount: null });
});

test.each(["abc", "-500", "12.345"])("budget %j is refused", (text) => {
  expect(parseBudget(text).error).toEqual(expect.any(String));
});

test("the budget is saved per currency, replaced when saved again, and can be removed", async () => {
  const db = await newDatabase();
  expect(await getBudget(db, "INR")).toBeNull();

  await setBudget(db, "INR", 1200000);
  await setBudget(db, "INR", 1500000);
  await setBudget(db, "EUR", 80000);
  expect(await getBudget(db, "INR")).toBe(1500000);
  expect(await getBudget(db, "EUR")).toBe(80000);

  await setBudget(db, "INR", null); // back to money coming in
  expect(await getBudget(db, "INR")).toBeNull();
  expect((await allowanceInputs(db, TODAY, "EUR")).budget).toBe(80000);
});

// --- Adding what was left from earlier months ---

test("what was left from earlier months is added only if you chose it, and never with a budget", () => {
  expect(moneyThisMonth({ ...inputs, leftover: 500000 })).toBe(2500000);
  expect(moneyThisMonth({ ...inputs, budget: 1200000, leftover: 500000 })).toBe(1200000);
});

test("the leftover is Your money at the start of the month, counted only when you chose it", async () => {
  const db = await newDatabase();
  await addCheck(db, "INR", 1000000, new Date(2026, 9, 31, 20, 0)); // ₹10,000 on 31 Oct
  await addPayment(db, payment({ amount_minor: 200000, payment_date: "2026-10-31", payment_time: "21:00" }));
  await addPayment(db, payment({ type: "income", amount_minor: 1500000, payment_date: "2026-11-01" }));

  const off = await allowanceInputs(db, TODAY, "INR");
  expect(off).toMatchObject({ addLeftover: false, leftoverAvailable: 800000, leftover: 0 });

  await setAddLeftover(db, "INR", true);
  expect(await getAddLeftover(db, "INR")).toBe(true);
  expect(await allowanceInputs(db, TODAY, "INR")).toMatchObject({ received: 1500000, leftover: 800000 });

  await setBudget(db, "INR", 1200000);
  expect((await allowanceInputs(db, TODAY, "INR")).leftover).toBe(0); // a budget is already what you allow
});

test("with no balance set, or a leftover below 0, nothing is added", async () => {
  const db = await newDatabase();
  await setAddLeftover(db, "INR", true);
  await addPayment(db, payment({ type: "income", amount_minor: 1500000, payment_date: "2026-10-01" }));
  expect((await allowanceInputs(db, TODAY, "INR")).leftover).toBe(0); // no balance check yet

  await addCheck(db, "INR", -50000, new Date(2026, 9, 31, 20, 0)); // overdrawn on 31 Oct
  expect((await allowanceInputs(db, TODAY, "INR")).leftoverAvailable).toBe(0);
});
