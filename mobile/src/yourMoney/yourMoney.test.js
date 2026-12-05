/** @jest-environment node */
import { openMemoryDatabase } from "../db/memoryDatabase";
import { migrate } from "../db/migrate";
import { addPayment } from "../payments/paymentsDb";
import { loadSamplePayments } from "../payments/samplePayments";
import { moneyByMonth, parseBalance } from "./yourMoney";
import { addCheck, deleteCheck, listChecks, yourMoney } from "./yourMoneyDb";

const pay = (type, amount, date, time = "12:00") => ({ type, amount_minor: amount, payment_date: date, payment_time: time });
const check = (id, amount, date, time) => ({ id, amount_minor: amount, check_date: date, check_time: time });

// Two months: ₹15,000 pocket money and some spending in each.
const PAYMENTS = [
  pay("income", 1500000, "2026-11-01"),
  pay("expense", 300000, "2026-11-10"),
  pay("expense", 200000, "2026-11-20"),
  pay("income", 1500000, "2026-12-01"),
  pay("expense", 400000, "2026-12-03"),
];

test("each month starts with what the month before left", () => {
  const { months } = moneyByMonth(PAYMENTS, [check(1, 1200000, "2026-11-01", "09:00")], "2026-12");
  expect(months).toEqual([
    { month: "2026-11", start: 1200000, in: 1500000, out: 500000, unrecorded: 0, left: 2200000 },
    { month: "2026-12", start: 2200000, in: 1500000, out: 400000, unrecorded: 0, left: 3300000 },
  ]);
});

test("what you say you have now works back to the start, so the first check always fits", () => {
  // Said on 6 Dec: ₹33,000 now. Everything recorded before adds up to +₹21,000, so you started with ₹12,000.
  const result = moneyByMonth(PAYMENTS, [check(1, 3300000, "2026-12-06", "10:15")], "2026-12");
  expect(result.months[0].start).toBe(1200000);
  expect(result.now).toBe(3300000);
  expect(result.checks).toEqual([{ id: 1, difference: 0 }]);
});

test("a later check makes the total exact, and the difference shows as unrecorded in its month", () => {
  const checks = [check(1, 1200000, "2026-11-01", "09:00"), check(2, 3288000, "2026-12-06", "10:15")];
  const result = moneyByMonth(PAYMENTS, checks, "2026-12");
  expect(result.now).toBe(3288000);
  expect(result.months[1]).toMatchObject({ unrecorded: -12000, left: 3288000 });
  expect(result.checks).toEqual([{ id: 1, difference: 0 }, { id: 2, difference: -12000 }]);
});

test("payments after a check count from it; same minute: the payment came first", () => {
  const checks = [check(1, 1000000, "2026-12-06", "10:15")];
  const payments = [pay("expense", 5000, "2026-12-06", "10:15"), pay("expense", 6000, "2026-12-06", "18:30")];
  const result = moneyByMonth(payments, checks, "2026-12");
  expect(result.now).toBe(994000); // only the 18:30 one comes off the ₹10,000
  expect(result.months[0].start).toBe(1005000); // the 10:15 one was before the check
});

test("payments for someone else lower your money until they pay you back", () => {
  const checks = [check(1, 1000000, "2026-12-01", "09:00")];
  const medicines = pay("expense", 84000, "2026-12-02");
  expect(moneyByMonth([medicines], checks, "2026-12").now).toBe(916000);
  const paidBack = pay("income", 84000, "2026-12-05");
  expect(moneyByMonth([medicines, paidBack], checks, "2026-12").now).toBe(1000000);
});

test("with no check, it starts from 0 and says so", () => {
  const result = moneyByMonth(PAYMENTS, [], "2026-12");
  expect(result.checked).toBe(false);
  expect(result.months[0].start).toBe(0);
  expect(result.now).toBe(2100000);
});

test("months with nothing in them are still listed, and nothing at all gives just this month", () => {
  const result = moneyByMonth([pay("income", 100000, "2026-09-15")], [], "2026-12");
  expect(result.months.map((m) => [m.month, m.start, m.left])).toEqual([
    ["2026-09", 0, 100000],
    ["2026-10", 100000, 100000],
    ["2026-11", 100000, 100000],
    ["2026-12", 100000, 100000],
  ]);
  expect(moneyByMonth([], [], "2026-12").months).toEqual([
    { month: "2026-12", start: 0, in: 0, out: 0, unrecorded: 0, left: 0 },
  ]);
});

test.each([
  ["23,400", 2340000],
  ["23400.50", 2340050],
  ["0", 0],
  ["-500", -50000],
  ["−1,000", -100000],
])("%j is read as %i paise", (text, amount) => {
  expect(parseBalance(text)).toEqual({ amount });
});

test.each(["", "abc", "12.345", "--5"])("%j is refused", (text) => {
  expect(parseBalance(text).error).toBe("Enter how much you have, like 23400.");
});

// --- In the database ---

async function newDatabase() {
  const db = await openMemoryDatabase();
  await migrate(db);
  return db;
}

function payment(changes) {
  return {
    type: "expense", name: "Chai", amount_minor: 6000, currency: "INR", payment_date: "2026-12-02",
    payment_time: "09:00", note: null, category_id: null, payment_method_id: null, tags: [], ...changes,
  };
}

test("the first check is exact; a later one records the difference", async () => {
  const db = await newDatabase();
  await addPayment(db, payment({ type: "income", name: "Pocket money", amount_minor: 1500000, payment_date: "2026-12-01" }));
  await addPayment(db, payment());

  expect(await addCheck(db, "INR", 2340000, new Date(2026, 11, 6, 10, 15))).toEqual({ difference: 0 });
  await addPayment(db, payment({ payment_date: "2026-12-07", amount_minor: 10000 }));
  expect(await addCheck(db, "INR", 2318000, new Date(2026, 11, 8, 20, 0))).toEqual({ difference: -12000 });

  const result = await yourMoney(db, "INR", new Date(2026, 11, 8, 21, 0));
  expect(result.now).toBe(2318000);
  expect(result.months[0]).toMatchObject({ start: 846000, in: 1500000, out: 16000, unrecorded: -12000 });
});

test("payments dated after today don't count yet; other currencies never mix", async () => {
  const db = await newDatabase();
  await addCheck(db, "INR", 100000, new Date(2026, 11, 6, 10, 0));
  await addPayment(db, payment({ payment_date: "2026-12-20" })); // added ahead of time
  await addPayment(db, payment({ currency: "EUR", payment_date: "2026-12-06", payment_time: "11:00" }));

  expect((await yourMoney(db, "INR", new Date(2026, 11, 6, 12, 0))).now).toBe(100000);
  expect((await yourMoney(db, "EUR", new Date(2026, 11, 6, 12, 0))).checked).toBe(false);
});

test("deleting a check typed by mistake works the totals out without it", async () => {
  const db = await newDatabase();
  await addCheck(db, "INR", 100000, new Date(2026, 11, 6, 10, 0));
  await addCheck(db, "INR", 10000, new Date(2026, 11, 6, 10, 5)); // meant ₹1,000.00, typed ₹100
  const [, mistake] = await listChecks(db, "INR");

  await deleteCheck(db, mistake.id);

  const result = await yourMoney(db, "INR", new Date(2026, 11, 6, 12, 0));
  expect(result.now).toBe(100000);
  expect(result.months[0].unrecorded).toBe(0);
});

test("the sample data's correction shows ₹150 unrecorded, and Your money stays above 0", async () => {
  const db = await newDatabase();
  await loadSamplePayments(db, "2026-12-06");

  const result = await yourMoney(db, "INR", new Date(2026, 11, 6, 12, 0));
  expect(result.checks.map((check) => check.difference)).toEqual([0, -15000]);
  expect(result.now).toBeGreaterThan(0);
});
