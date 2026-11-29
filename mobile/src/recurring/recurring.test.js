/** @jest-environment node */
import { openMemoryDatabase } from "../db/memoryDatabase";
import { migrate } from "../db/migrate";
import {
  addRecurring,
  cancelRecurring,
  catchUp,
  catchUpOnce,
  deleteRecurring,
  getRecurring,
  isDue,
  listRecurring,
  pauseRecurring,
  paymentsAddedBy,
  resumeRecurring,
  updateRecurring,
} from "./recurringDb";
import { monthlyCost, nextDue, roundDiv, skipMissed, yearlyCost } from "./schedule";
import { summarise } from "./summary";
import { validateRecurring } from "./validateRecurring";

const TODAY = "2026-11-29";

async function newDatabase() {
  const db = await openMemoryDatabase();
  await migrate(db);
  return db;
}

function netflix(changes = {}) {
  return {
    type: "expense",
    name: "Netflix",
    amount_minor: 19900,
    currency: "INR",
    note: null,
    category_id: null,
    payment_method_id: null,
    frequency: "monthly",
    start_date: "2026-11-05",
    end_date: null,
    ...changes,
  };
}

async function paymentDates(db, recurringId) {
  const rows = await db.getAllAsync(
    "SELECT payment_date FROM payments WHERE recurring_payment_id = ? ORDER BY payment_date",
    [recurringId]
  );
  return rows.map((row) => row.payment_date);
}

// --- The schedule ---

test.each([
  ["2026-01-31", "monthly", 31, "2026-02-28"], // February is shorter
  ["2026-02-28", "monthly", 31, "2026-03-31"], // back to the 31st, not stuck on the 28th
  ["2026-03-31", "monthly", 31, "2026-04-30"], // April has 30 days
  ["2028-01-31", "monthly", 31, "2028-02-29"], // leap year
  ["2026-12-15", "monthly", 15, "2027-01-15"], // into the next year
  ["2026-11-29", "weekly", 29, "2026-12-06"],
  ["2028-02-29", "yearly", 29, "2029-02-28"], // no 29 Feb in 2029
  ["2029-02-28", "yearly", 29, "2030-02-28"],
  ["2031-02-28", "yearly", 29, "2032-02-29"], // back on the 29th in the next leap year
])("after %s, %s (anchor day %i) comes %s", (current, frequency, anchorDay, next) => {
  expect(nextDue(current, frequency, anchorDay)).toBe(next);
});

test("an unknown frequency is an error", () => {
  expect(() => nextDue("2026-11-05", "daily", 5)).toThrow();
});

test.each([
  [10000, "weekly", 520000, 43333], // Rs 100 a week: Rs 5,200 a year, Rs 433.33 a month
  [19900, "monthly", 238800, 19900],
  [149900, "yearly", 149900, 12492], // Rs 1,499 a year: Rs 124.92 a month (124.9166... rounds up)
])("%i paise %s costs %i a year and %i a month", (amount, frequency, yearly, monthly) => {
  expect(yearlyCost(amount, frequency)).toBe(yearly);
  expect(monthlyCost(amount, frequency)).toBe(monthly);
});

test("rounding is to the nearest, and halves round up", () => {
  expect(roundDiv(7, 2)).toBe(4); // 3.5 -> 4
  expect(roundDiv(5, 3)).toBe(2); // 1.67 -> 2
  expect(roundDiv(4, 3)).toBe(1); // 1.33 -> 1
});

// --- Rules ---

test("a sensible schedule passes", () => {
  expect(validateRecurring({ frequency: "monthly", startDate: "2026-11-05" }, TODAY)).toEqual({});
});

test.each([
  ["frequency", { frequency: "daily", startDate: "2026-11-05" }],
  ["date", { frequency: "monthly", startDate: "2025-11-28" }], // more than a year ago
  ["date", { frequency: "monthly", startDate: "2026-02-30" }],
  ["endDate", { frequency: "monthly", startDate: "2026-11-05", endDate: "2026-11-01" }],
])("a wrong %s is explained", (field, schedule) => {
  expect(Object.keys(validateRecurring(schedule, TODAY).errors)).toEqual([field]);
});

test("exactly a year ago is still allowed", () => {
  expect(validateRecurring({ frequency: "monthly", startDate: "2025-11-29" }, TODAY)).toEqual({});
});

// --- Is a payment due? ---

test.each([
  ["active and due today", {}, true],
  ["due in the future", { next_due_date: "2026-11-30" }, false],
  ["paused", { status: "paused" }, false],
  ["cancelled", { status: "cancelled" }, false],
  ["past its end date", { end_date: "2026-11-28" }, false],
  ["due on its end date", { end_date: "2026-11-29" }, true],
])("%s: %s", (_, changes, due) => {
  expect(isDue({ status: "active", next_due_date: TODAY, end_date: null, ...changes }, TODAY)).toBe(due);
});

// --- Setting one up, and the catch-up ---

test("a recurring payment that started today adds today's payment at once", async () => {
  const db = await newDatabase();

  const { id, added } = await addRecurring(db, netflix({ start_date: TODAY }), TODAY);

  expect(added).toBe(1);
  expect(await paymentDates(db, id)).toEqual([TODAY]);
  expect((await listRecurring(db))[0].next_due_date).toBe("2026-12-29");
});

test("one that started in the past adds every payment it missed, with its details", async () => {
  const db = await newDatabase();

  const { id, added } = await addRecurring(db, netflix({ start_date: "2026-08-31" }), TODAY);

  expect(added).toBe(3);
  expect(await paymentDates(db, id)).toEqual(["2026-08-31", "2026-09-30", "2026-10-31"]);
  const payment = await db.getFirstAsync("SELECT type, name, amount_minor, currency FROM payments LIMIT 1");
  expect(payment).toEqual({ type: "expense", name: "Netflix", amount_minor: 19900, currency: "INR" });
  expect((await listRecurring(db))[0].next_due_date).toBe("2026-11-30");
});

test("one that starts in the future adds nothing yet", async () => {
  const db = await newDatabase();

  const { id, added } = await addRecurring(db, netflix({ start_date: "2026-12-05" }), TODAY);

  expect(added).toBe(0);
  expect(await paymentDates(db, id)).toEqual([]);
});

test("the catch-up adds what came due since, and running it twice adds nothing twice", async () => {
  const db = await newDatabase();
  const { id } = await addRecurring(db, netflix(), TODAY); // adds 5 Nov

  expect(await catchUp(db, "2027-01-10")).toBe(2); // 5 Dec, 5 Jan
  expect(await catchUp(db, "2027-01-10")).toBe(0);

  expect(await paymentDates(db, id)).toEqual(["2026-11-05", "2026-12-05", "2027-01-05"]);
});

test("two catch-ups started at the same moment add each payment once", async () => {
  const db = await newDatabase();
  const { id } = await addRecurring(db, netflix(), TODAY);

  await Promise.all([catchUpOnce(db, "2027-01-10"), catchUpOnce(db, "2027-01-10")]);

  expect(await paymentDates(db, id)).toEqual(["2026-11-05", "2026-12-05", "2027-01-05"]);
});

test("the catch-up skips paused and cancelled ones, and stops at the end date", async () => {
  const db = await newDatabase();
  const paused = await addRecurring(db, netflix({ name: "Paused" }), TODAY);
  const cancelled = await addRecurring(db, netflix({ name: "Cancelled" }), TODAY);
  const ending = await addRecurring(db, netflix({ name: "Ends in December", end_date: "2026-12-31" }), TODAY);
  await db.runAsync("UPDATE recurring_payments SET status = 'paused' WHERE id = ?", [paused.id]);
  await db.runAsync("UPDATE recurring_payments SET status = 'cancelled' WHERE id = ?", [cancelled.id]);

  await catchUp(db, "2027-03-10");

  expect(await paymentDates(db, paused.id)).toEqual(["2026-11-05"]);
  expect(await paymentDates(db, cancelled.id)).toEqual(["2026-11-05"]);
  expect(await paymentDates(db, ending.id)).toEqual(["2026-11-05", "2026-12-05"]);
});

test("a payment already there for that date isn't added again", async () => {
  const db = await newDatabase();
  const { id } = await addRecurring(db, netflix(), TODAY);
  // Pretend the due date was never moved forward (say, the app closed at the wrong moment).
  await db.runAsync("UPDATE recurring_payments SET next_due_date = '2026-11-05' WHERE id = ?", [id]);

  await catchUp(db, TODAY);

  expect(await paymentDates(db, id)).toEqual(["2026-11-05"]);
});

test("added payments keep the recurring payment's category and method", async () => {
  const db = await newDatabase();
  const { id: category } = await db.getFirstAsync("SELECT id FROM categories WHERE name = 'Video streaming'");
  const { id: method } = await db.getFirstAsync("SELECT id FROM payment_methods WHERE name = 'Debit card'");

  await addRecurring(db, netflix({ category_id: category, payment_method_id: method }), TODAY);

  expect(await db.getFirstAsync("SELECT category_id, payment_method_id FROM payments")).toEqual({
    category_id: category,
    payment_method_id: method,
  });
});

// --- The Subscriptions totals ---

function item(name, amount, frequency, kind, changes = {}) {
  return { name, amount_minor: amount, frequency, category_name: kind, type: "expense", status: "active", currency: "INR", ...changes };
}

test("active expenses are grouped by kind, most expensive first, with monthly and yearly totals", () => {
  const list = [
    item("Netflix", 19900, "monthly", "Video streaming"),
    item("Amazon Prime", 149900, "yearly", "Video streaming"),
    item("Spotify", 11900, "monthly", "Music streaming"),
    item("Gym", 120000, "monthly", "Gym & fitness"),
    item("Paused gym", 120000, "monthly", "Gym & fitness", { status: "paused" }),
    item("Pocket money", 1500000, "monthly", "Money from home", { type: "income" }),
  ];

  const [inr] = summarise(list, "expense");

  expect(inr.kinds.map((kind) => [kind.kind, kind.monthly, kind.yearly])).toEqual([
    ["Gym & fitness", 120000, 1440000],
    ["Video streaming", 32392, 388700], // (199 x 12 + 1,499) / 12 = 323.92 a month
    ["Music streaming", 11900, 142800],
  ]);
  expect(inr.yearly).toBe(1440000 + 388700 + 142800);
  expect(inr.monthly).toBe(roundDiv(inr.yearly, 12));
  expect(inr.count).toBe(4);
});

test("income is added up separately, and an uncategorised one counts as Other", () => {
  const list = [
    item("Pocket money", 1500000, "monthly", "Money from home", { type: "income" }),
    item("Mystery", 5000, "monthly", null),
  ];

  expect(summarise(list, "income")[0].kinds.map((kind) => kind.kind)).toEqual(["Money from home"]);
  expect(summarise(list, "expense")[0].kinds.map((kind) => kind.kind)).toEqual(["Other"]);
});

test("rupees and euros get separate totals", () => {
  const list = [item("Netflix", 19900, "monthly", "Video streaming"), item("Spotify DE", 1099, "monthly", "Music streaming", { currency: "EUR" })];

  expect(summarise(list, "expense").map((group) => [group.currency, group.monthly])).toEqual([
    ["EUR", 1099],
    ["INR", 19900],
  ]);
});

// --- Changing, pausing, resuming, cancelling, deleting ---

async function amounts(db, id) {
  const rows = await db.getAllAsync(
    "SELECT payment_date, amount_minor FROM payments WHERE recurring_payment_id = ? ORDER BY payment_date",
    [id]
  );
  return rows.map((row) => [row.payment_date, row.amount_minor]);
}

function changes(overrides = {}) {
  return { name: "Netflix", amount_minor: 19900, category_id: null, payment_method_id: null, note: null, end_date: null, ...overrides };
}

test("a price change applies to future payments only", async () => {
  const db = await newDatabase();
  const { id } = await addRecurring(db, netflix({ start_date: "2026-10-05" }), TODAY); // Oct, Nov at 199

  expect(await updateRecurring(db, id, changes({ amount_minor: 22900 }), TODAY)).toEqual({});
  await catchUp(db, "2026-12-10");

  expect(await amounts(db, id)).toEqual([
    ["2026-10-05", 19900],
    ["2026-11-05", 19900],
    ["2026-12-05", 22900],
  ]);
});

test("payments already due when the price changes keep the old price", async () => {
  const db = await newDatabase();
  const { id } = await addRecurring(db, netflix(), TODAY); // 5 Nov
  // The app wasn't opened in December; the change is made on 10 January.

  await updateRecurring(db, id, changes({ amount_minor: 22900 }), "2027-01-10");
  await catchUp(db, "2027-02-10");

  expect(await amounts(db, id)).toEqual([
    ["2026-11-05", 19900],
    ["2026-12-05", 19900],
    ["2027-01-05", 19900],
    ["2027-02-05", 22900],
  ]);
});

test("an end date before the start is refused when changing", async () => {
  const db = await newDatabase();
  const { id } = await addRecurring(db, netflix(), TODAY);

  expect((await updateRecurring(db, id, changes({ end_date: "2026-10-31" }), TODAY)).error).toEqual(expect.any(String));
});

test("while paused nothing is added; resuming skips what was missed", async () => {
  const db = await newDatabase();
  const { id } = await addRecurring(db, netflix(), TODAY); // 5 Nov

  await pauseRecurring(db, id, "2026-12-01");
  await catchUp(db, "2027-02-20"); // 5 Dec, 5 Jan, 5 Feb fall while paused
  await resumeRecurring(db, id, "2027-02-20");
  await catchUp(db, "2027-03-10");

  expect(await paymentDates(db, id)).toEqual(["2026-11-05", "2027-03-05"]);
});

test("pausing adds the payments that were due before the pause", async () => {
  const db = await newDatabase();
  const { id } = await addRecurring(db, netflix(), TODAY); // 5 Nov

  await pauseRecurring(db, id, "2027-01-10"); // 5 Dec and 5 Jan were due, never added yet

  expect(await paymentDates(db, id)).toEqual(["2026-11-05", "2026-12-05", "2027-01-05"]);
  expect((await getRecurring(db, id)).status).toBe("paused");
});

test("resuming on a due day adds that day's payment", async () => {
  const db = await newDatabase();
  const { id } = await addRecurring(db, netflix(), TODAY);
  await pauseRecurring(db, id, TODAY);

  await resumeRecurring(db, id, "2027-01-05");

  expect(await paymentDates(db, id)).toEqual(["2026-11-05", "2027-01-05"]);
});

test("cancelling is final: no more payments, and it can't be resumed, paused or changed", async () => {
  const db = await newDatabase();
  const { id } = await addRecurring(db, netflix(), TODAY);

  await cancelRecurring(db, id, TODAY);
  await catchUp(db, "2027-03-10");

  expect(await paymentDates(db, id)).toEqual(["2026-11-05"]);
  expect((await resumeRecurring(db, id, TODAY)).error).toEqual(expect.any(String));
  expect((await pauseRecurring(db, id, TODAY)).error).toEqual(expect.any(String));
  expect((await updateRecurring(db, id, changes(), TODAY)).error).toEqual(expect.any(String));
  expect((await getRecurring(db, id)).status).toBe("cancelled");
});

test("deleting a recurring payment keeps the payments it added", async () => {
  const db = await newDatabase();
  const { id } = await addRecurring(db, netflix({ start_date: "2026-10-05" }), TODAY);

  await deleteRecurring(db, id);

  expect(await getRecurring(db, id)).toBeNull();
  const kept = await db.getAllAsync("SELECT payment_date, recurring_payment_id FROM payments ORDER BY payment_date");
  expect(kept).toEqual([
    { payment_date: "2026-10-05", recurring_payment_id: null },
    { payment_date: "2026-11-05", recurring_payment_id: null },
  ]);
});

test("the payments a recurring payment added are listed newest first", async () => {
  const db = await newDatabase();
  const { id } = await addRecurring(db, netflix({ start_date: "2026-09-05" }), TODAY);

  expect((await paymentsAddedBy(db, id)).map((payment) => payment.payment_date)).toEqual([
    "2026-11-05",
    "2026-10-05",
    "2026-09-05",
  ]);
});

test.each([
  ["2026-12-05", "2027-02-20", "2027-03-05"], // missed Dec, Jan, Feb
  ["2026-12-05", "2026-12-05", "2026-12-05"], // due today: kept
  ["2026-12-05", "2026-11-29", "2026-12-05"], // still in the future: unchanged
])("after %s, resuming on %s makes the next due date %s", (next, today, result) => {
  expect(skipMissed(next, "monthly", 5, today)).toBe(result);
});
test("resuming one that isn't paused changes nothing, so no due payment is skipped", async () => {
  const db = await newDatabase();
  const { id } = await addRecurring(db, netflix(), TODAY); // next due 5 Dec
  const before = await getRecurring(db, id);

  expect(await resumeRecurring(db, id, "2027-02-20")).toEqual({});

  expect(await getRecurring(db, id)).toEqual(before);
  await catchUp(db, "2027-02-20");
  expect(await paymentDates(db, id)).toEqual(["2026-11-05", "2026-12-05", "2027-01-05", "2027-02-05"]);
});