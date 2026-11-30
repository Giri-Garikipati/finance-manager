/** @jest-environment node */
import { openMemoryDatabase } from "../db/memoryDatabase";
import { migrate } from "../db/migrate";
import { addRecurring, pauseRecurring } from "../recurring/recurringDb";
import { getNotifySettings, setNotifySettings } from "./notifyDb";
import { rebookNotifications } from "./rebook";
import { MAX_NOTIFICATIONS, plannedNotifications, wording } from "./schedule";
import { bookNotifications, cancelNotifications } from "./scheduler";

// The phone part is replaced by pretend functions: the tests check what would be booked.
jest.mock("./scheduler", () => ({
  hasPermission: jest.fn(async () => true),
  askPermission: jest.fn(async () => true),
  bookNotifications: jest.fn(async () => {}),
  cancelNotifications: jest.fn(async () => {}),
}));

const TODAY = "2026-11-30";

function repeating(changes) {
  return {
    id: 1, type: "expense", name: "Netflix", amount_minor: 19900, currency: "INR",
    frequency: "monthly", start_date: "2026-01-05", end_date: null, next_due_date: "2026-12-05", status: "active",
    ...changes,
  };
}

const plan = (list, options = {}) => plannedNotifications(list, { today: TODAY, nowTime: "08:00", ...options });

// --- The words ---

test("money out and money in are worded differently, with the amount", () => {
  expect(wording(repeating(), false).title).toBe("Netflix: ₹199.00 today");
  expect(wording(repeating({ type: "income", name: "Salary", amount_minor: 1500000 }), false).title).toBe("Salary: +₹15,000.00 today");
});

test("with amounts hidden, no amount appears anywhere in the notification", () => {
  const out = wording(repeating(), true);
  const income = wording(repeating({ type: "income", name: "Salary" }), true);
  expect(out.title).toBe("Netflix is due today");
  expect(income.title).toBe("Salary comes in today");
  expect(`${out.title}${out.body}${income.title}${income.body}`).not.toMatch(/₹|\d/);
});

// --- Which dates ---

test("a monthly payment gets one notification per month for the next 60 days, at the chosen time", () => {
  const planned = plan([repeating()], { time: "20:30" });
  expect(planned.map((n) => [n.date, n.time])).toEqual([["2026-12-05", "20:30"], ["2027-01-05", "20:30"]]);
  expect(planned[0].id).toBe("repeating-1-2026-12-05");
});

test("weekly and yearly payments get their own dates", () => {
  const weekly = plan([repeating({ frequency: "weekly", start_date: "2026-11-02", next_due_date: "2026-12-07" })]);
  expect(weekly.map((n) => n.date).slice(0, 3)).toEqual(["2026-12-07", "2026-12-14", "2026-12-21"]);
  const yearly = plan([repeating({ frequency: "yearly", start_date: "2025-12-20", next_due_date: "2026-12-20" })]);
  expect(yearly.map((n) => n.date)).toEqual(["2026-12-20"]);
});

test("paused, cancelled and ended payments get no notifications", () => {
  expect(plan([repeating({ status: "paused" })])).toEqual([]);
  expect(plan([repeating({ status: "cancelled" })])).toEqual([]);
  expect(plan([repeating({ end_date: "2026-12-31" })]).map((n) => n.date)).toEqual(["2026-12-05"]);
});

test("a payment due today gets a notification only if its time hasn't passed yet", () => {
  const dueToday = repeating({ next_due_date: TODAY, start_date: "2026-01-30" });
  expect(plan([dueToday], { nowTime: "08:00", time: "09:00" })[0].date).toBe(TODAY);
  expect(plan([dueToday], { nowTime: "09:00", time: "09:00" })[0].date).not.toBe(TODAY);
});

test("they come soonest first, and there are never more than the phone allows", () => {
  const many = Array.from({ length: 20 }, (_, i) =>
    repeating({ id: i + 1, name: `Daily-ish ${i}`, frequency: "weekly", start_date: "2026-11-30", next_due_date: "2026-12-01" })
  );
  const planned = plan(many);
  expect(planned).toHaveLength(MAX_NOTIFICATIONS);
  expect(planned.every((n, i) => i === 0 || planned[i - 1].date <= n.date)).toBe(true);
});

// --- Settings and booking ---

async function newDatabase() {
  const db = await openMemoryDatabase();
  await migrate(db);
  return db;
}

test("notifications are off at 9:00 am with amounts shown until you change them", async () => {
  const db = await newDatabase();
  expect(await getNotifySettings(db)).toEqual({ on: false, time: "09:00", hideAmounts: false });

  await setNotifySettings(db, { on: true, time: "20:30", hideAmounts: true });
  expect(await getNotifySettings(db)).toEqual({ on: true, time: "20:30", hideAmounts: true });
  await expect(setNotifySettings(db, { time: "25:00" })).rejects.toThrow();
});

test("when they're off, nothing is booked and anything booked is removed", async () => {
  const db = await newDatabase();
  jest.clearAllMocks();
  await addRecurring(db, { ...repeating(), id: undefined, note: null, category_id: null, payment_method_id: null }, TODAY);

  expect(await rebookNotifications(db, new Date(2026, 10, 30, 8, 0))).toEqual([]);
  expect(cancelNotifications).toHaveBeenCalled();
  expect(bookNotifications).not.toHaveBeenCalled();
});

test("when they're on, the saved repeating payments are booked, and a paused one drops out", async () => {
  const db = await newDatabase();
  jest.clearAllMocks();
  await setNotifySettings(db, { on: true });
  const recurring = { type: "expense", name: "Netflix", amount_minor: 19900, currency: "INR", note: null, category_id: null, payment_method_id: null };
  const { id } = await addRecurring(db, { ...recurring, frequency: "monthly", start_date: "2026-12-05", end_date: null }, TODAY);

  const booked = await rebookNotifications(db, new Date(2026, 10, 30, 8, 0));
  expect(booked.map((n) => [n.date, n.title])).toEqual([["2026-12-05", "Netflix: ₹199.00 today"], ["2027-01-05", "Netflix: ₹199.00 today"]]);
  expect(bookNotifications).toHaveBeenLastCalledWith(booked);

  await pauseRecurring(db, id, TODAY);
  expect(await rebookNotifications(db, new Date(2026, 10, 30, 8, 0))).toEqual([]);
});
