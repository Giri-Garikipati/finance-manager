// What "Safe to spend today" asks the database, and the keep-aside setting.
import { monthDays, monthOf } from "../dates";
import { listRecurring } from "../recurring/recurringDb";
import { yourMoney } from "../yourMoney/yourMoneyDb";
import { daysLeftInMonth, stillDueThisMonth } from "./allowance";

function keepAsideKey(currency) {
  return `keep_aside:${currency}`; // one amount per currency
}

/** How much to keep aside each month, in paise (0 if never set). */
export async function getKeepAside(db, currency) {
  const row = await db.getFirstAsync("SELECT value FROM settings WHERE key = ?", [keepAsideKey(currency)]);
  return row ? Number(row.value) : 0;
}

/** Saves the keep-aside amount (in paise). Saving again replaces the old amount. */
export async function setKeepAside(db, currency, amountMinor) {
  await db.runAsync(
    `INSERT INTO settings (key, value) VALUES (?, ?)
     ON CONFLICT (key) DO UPDATE SET value = excluded.value`,
    [keepAsideKey(currency), String(amountMinor)]
  );
}

function budgetKey(currency) {
  return `monthly_budget:${currency}`; // one budget per currency
}

/** The monthly budget you set, in paise, or null if you haven't set one (then income counts). */
export async function getBudget(db, currency) {
  const row = await db.getFirstAsync("SELECT value FROM settings WHERE key = ?", [budgetKey(currency)]);
  return row ? Number(row.value) : null;
}

/** Saves the monthly budget (in paise), or removes it with null, going back to income. */
export async function setBudget(db, currency, amountMinor) {
  if (amountMinor === null) {
    await db.runAsync("DELETE FROM settings WHERE key = ?", [budgetKey(currency)]);
    return;
  }
  await db.runAsync(
    `INSERT INTO settings (key, value) VALUES (?, ?)
     ON CONFLICT (key) DO UPDATE SET value = excluded.value`,
    [budgetKey(currency), String(amountMinor)]
  );
}

function addLeftoverKey(currency) {
  return `add_leftover:${currency}`; // one choice per currency
}

/** Whether "My income" also adds what was left from earlier months (off until you choose it). */
export async function getAddLeftover(db, currency) {
  const row = await db.getFirstAsync("SELECT value FROM settings WHERE key = ?", [addLeftoverKey(currency)]);
  return row?.value === "1";
}

/** Saves that choice. */
export async function setAddLeftover(db, currency, on) {
  await db.runAsync(
    `INSERT INTO settings (key, value) VALUES (?, ?)
     ON CONFLICT (key) DO UPDATE SET value = excluded.value`,
    [addLeftoverKey(currency), on ? "1" : "0"]
  );
}

/**
 * What was left from earlier months: "Your money" at the start of `today`'s month. 0 until
 * you've told the app what you have (it would only be a guess), and 0 when it's below 0.
 */
async function leftoverAtMonthStart(db, today, currency) {
  const [year, month, day] = today.split("-").map(Number);
  const money = await yourMoney(db, currency, new Date(year, month - 1, day, 12));
  const start = money.months[money.months.length - 1].start;
  return money.checked && start > 0 ? start : 0;
}

/**
 * Everything dailyAllowance needs for `today`'s month in one currency, plus the upcoming
 * recurring payments by name, for the "How it's worked out" list.
 * leftoverAvailable is what was left from earlier months; leftover is the part that counts
 * (all of it if you chose "add what was left" and have no budget, otherwise 0).
 */
export async function allowanceInputs(db, today, currency) {
  const { first, last } = monthDays(monthOf(today));
  // One query splits the month's payments into before today, today and later
  // (payments dated later this month, added ahead of time). CASE picks which sum an
  // amount goes into. Payments for someone else (and their paybacks) aren't your own
  // spending or income, so they're left out (person_id IS NULL).
  const rows = await db.getAllAsync(
    `SELECT type,
            COALESCE(SUM(CASE WHEN payment_date < ? THEN amount_minor END), 0) AS before_today,
            COALESCE(SUM(CASE WHEN payment_date = ? THEN amount_minor END), 0) AS today,
            COALESCE(SUM(CASE WHEN payment_date > ? THEN amount_minor END), 0) AS later
     FROM payments
     WHERE currency = ? AND payment_date BETWEEN ? AND ? AND person_id IS NULL
     GROUP BY type`,
    [today, today, today, currency, first, last]
  );
  const empty = { before_today: 0, today: 0, later: 0 };
  const income = rows.find((row) => row.type === "income") ?? empty;
  const spending = rows.find((row) => row.type === "expense") ?? empty;

  const recurring = await listRecurring(db);
  const billsDue = stillDueThisMonth(recurring, today, currency, "expense");
  const incomeDue = stillDueThisMonth(recurring, today, currency, "income");

  const budget = await getBudget(db, currency);
  const leftoverAvailable = await leftoverAtMonthStart(db, today, currency);
  const addLeftover = await getAddLeftover(db, currency);
  return {
    budget,
    received: income.before_today + income.today,
    stillComing: income.later + incomeDue.total,
    spentBeforeToday: spending.before_today,
    spentToday: spending.today,
    stillDue: spending.later + billsDue.total,
    keepAside: await getKeepAside(db, currency),
    daysLeft: daysLeftInMonth(today),
    upcomingIncome: incomeDue.items,
    upcomingBills: billsDue.items,
    addLeftover,
    leftoverAvailable,
    leftover: addLeftover && !budget ? leftoverAvailable : 0,
  };
}
