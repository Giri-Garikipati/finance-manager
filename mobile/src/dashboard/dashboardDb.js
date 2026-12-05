// The questions the dashboard asks the database. The database adds the numbers up
// (SUM ... GROUP BY), so a year of payments never has to be loaded into the app.
// Payments for someone else and their paybacks (person_id set) aren't your own spending or
// income, so every total here leaves them out.
import { listCategories } from "../categories/categoriesDb";
import { monthDays, monthsUpTo } from "../dates";
import { groupByMain, percent, savingsRate } from "./numbers";

/** The currencies that payments in a month use, A to Z: ["EUR", "INR"]. */
export async function currenciesIn(db, month) {
  const { first, last } = monthDays(month);
  const rows = await db.getAllAsync(
    "SELECT DISTINCT currency FROM payments WHERE payment_date BETWEEN ? AND ? ORDER BY currency",
    [first, last]
  );
  return rows.map((row) => row.currency);
}

/**
 * One month in one currency: { spent, received, saved, savingsRate, paymentsOut, paymentsIn }.
 * One query adds up both types; COALESCE turns "no payments" into 0 instead of nothing.
 */
export async function monthSummary(db, month, currency) {
  const { first, last } = monthDays(month);
  const rows = await db.getAllAsync(
    `SELECT type, COALESCE(SUM(amount_minor), 0) AS total, COUNT(*) AS count
     FROM payments
     WHERE currency = ? AND payment_date BETWEEN ? AND ? AND person_id IS NULL
     GROUP BY type`,
    [currency, first, last]
  );
  const byType = Object.fromEntries(rows.map((row) => [row.type, row]));
  const spent = byType.expense?.total ?? 0;
  const received = byType.income?.total ?? 0;
  return {
    spent,
    received,
    saved: received - spent,
    savingsRate: savingsRate(spent, received),
    paymentsOut: byType.expense?.count ?? 0,
    paymentsIn: byType.income?.count ?? 0,
  };
}

/**
 * Where the money went (type "expense") or came from ("income") in a month, by main
 * category with its sub-categories inside: see groupByMain for the shape.
 */
export async function byCategory(db, month, currency, type) {
  const { first, last } = monthDays(month);
  const perCategory = await db.getAllAsync(
    `SELECT category_id, SUM(amount_minor) AS total
     FROM payments
     WHERE currency = ? AND type = ? AND payment_date BETWEEN ? AND ? AND person_id IS NULL
     GROUP BY category_id`,
    [currency, type, first, last]
  );
  return groupByMain(perCategory, await listCategories(db));
}

/**
 * Spent, received, saved and savings rate for each of the `count` months ending with
 * `month`, oldest first. Months with no payments are 0, so a chart never has gaps.
 */
export async function trend(db, month, currency, count = 6) {
  const months = monthsUpTo(month, count);
  const first = monthDays(months[0]).first;
  const last = monthDays(months[months.length - 1]).last;
  // substr(payment_date, 1, 7) is the month: "2026-11-27" -> "2026-11".
  const rows = await db.getAllAsync(
    `SELECT substr(payment_date, 1, 7) AS month, type, SUM(amount_minor) AS total
     FROM payments
     WHERE currency = ? AND payment_date BETWEEN ? AND ? AND person_id IS NULL
     GROUP BY month, type`,
    [currency, first, last]
  );
  const totals = new Map(rows.map((row) => [`${row.month}/${row.type}`, row.total]));
  return months.map((key) => {
    const spent = totals.get(`${key}/expense`) ?? 0;
    const received = totals.get(`${key}/income`) ?? 0;
    return { month: key, spent, received, saved: received - spent, savingsRate: savingsRate(spent, received) };
  });
}

/**
 * What recurring payments actually charged in each of the `count` months ending with
 * `month` (payments they added, paused or cancelled ones included for the months they ran).
 */
export async function subscriptionsTrend(db, month, currency, count = 6) {
  const months = monthsUpTo(month, count);
  const first = monthDays(months[0]).first;
  const last = monthDays(months[months.length - 1]).last;
  const rows = await db.getAllAsync(
    `SELECT substr(payment_date, 1, 7) AS month, SUM(amount_minor) AS total
     FROM payments
     WHERE currency = ? AND type = 'expense' AND recurring_payment_id IS NOT NULL
       AND payment_date BETWEEN ? AND ? AND person_id IS NULL
     GROUP BY month`,
    [currency, first, last]
  );
  const totals = new Map(rows.map((row) => [row.month, row.total]));
  return months.map((key) => ({ month: key, total: totals.get(key) ?? 0 }));
}

/**
 * Spending per tag in a month, largest first: [{ name, total, share, count }]. A payment
 * with two tags counts in both, so tags can add up to more than was spent; each share is
 * of the month's whole spending.
 */
export async function byTag(db, month, currency) {
  const { first, last } = monthDays(month);
  const rows = await db.getAllAsync(
    `SELECT t.name, SUM(p.amount_minor) AS total, COUNT(*) AS count
     FROM payment_tags pt
     JOIN tags t ON t.id = pt.tag_id
     JOIN payments p ON p.id = pt.payment_id
     WHERE p.currency = ? AND p.type = 'expense' AND p.payment_date BETWEEN ? AND ? AND p.person_id IS NULL
     GROUP BY t.name`,
    [currency, first, last]
  );
  const { spent } = await monthSummary(db, month, currency);
  return rows
    .map((row) => ({ ...row, share: percent(row.total, spent) }))
    .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
}

/** Spending per payment method in a month, largest first, "Not recorded" for none. */
export async function byMethod(db, month, currency) {
  const { first, last } = monthDays(month);
  const rows = await db.getAllAsync(
    `SELECT COALESCE(m.name, 'Not recorded') AS name, SUM(p.amount_minor) AS total, COUNT(*) AS count
     FROM payments p
     LEFT JOIN payment_methods m ON m.id = p.payment_method_id
     WHERE p.currency = ? AND p.type = 'expense' AND p.payment_date BETWEEN ? AND ? AND p.person_id IS NULL
     GROUP BY m.id`,
    [currency, first, last]
  );
  const spent = rows.reduce((sum, row) => sum + row.total, 0);
  return rows
    .map((row) => ({ ...row, share: percent(row.total, spent) }))
    .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
}