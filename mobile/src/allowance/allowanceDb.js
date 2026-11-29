// What "Safe to spend today" asks the database, and the keep-aside setting.
import { monthDays, monthOf } from "../dates";
import { listRecurring } from "../recurring/recurringDb";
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

/**
 * Everything dailyAllowance needs for `today`'s month in one currency, plus the upcoming
 * recurring payments by name, for the "How it's worked out" list.
 */
export async function allowanceInputs(db, today, currency) {
  const { first, last } = monthDays(monthOf(today));
  // One query splits the month's payments into before today, today and later
  // (payments dated later this month, added ahead of time). CASE picks which sum an
  // amount goes into.
  const rows = await db.getAllAsync(
    `SELECT type,
            COALESCE(SUM(CASE WHEN payment_date < ? THEN amount_minor END), 0) AS before_today,
            COALESCE(SUM(CASE WHEN payment_date = ? THEN amount_minor END), 0) AS today,
            COALESCE(SUM(CASE WHEN payment_date > ? THEN amount_minor END), 0) AS later
     FROM payments
     WHERE currency = ? AND payment_date BETWEEN ? AND ?
     GROUP BY type`,
    [today, today, today, currency, first, last]
  );
  const empty = { before_today: 0, today: 0, later: 0 };
  const income = rows.find((row) => row.type === "income") ?? empty;
  const spending = rows.find((row) => row.type === "expense") ?? empty;

  const recurring = await listRecurring(db);
  const billsDue = stillDueThisMonth(recurring, today, currency, "expense");
  const incomeDue = stillDueThisMonth(recurring, today, currency, "income");

  return {
    budget: await getBudget(db, currency),
    received: income.before_today + income.today,
    stillComing: income.later + incomeDue.total,
    spentBeforeToday: spending.before_today,
    spentToday: spending.today,
    stillDue: spending.later + billsDue.total,
    keepAside: await getKeepAside(db, currency),
    daysLeft: daysLeftInMonth(today),
    upcomingIncome: incomeDue.items,
    upcomingBills: billsDue.items,
  };
}
