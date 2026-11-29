// The questions the dashboard asks the database. The database adds the numbers up
// (SUM ... GROUP BY), so a year of payments never has to be loaded into the app.
import { listCategories } from "../categories/categoriesDb";
import { monthDays } from "../dates";
import { groupByMain, savingsRate } from "./numbers";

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
     WHERE currency = ? AND payment_date BETWEEN ? AND ?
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
     WHERE currency = ? AND type = ? AND payment_date BETWEEN ? AND ?
     GROUP BY category_id`,
    [currency, type, first, last]
  );
  return groupByMain(perCategory, await listCategories(db));
}
