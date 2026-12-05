// What "Your money" asks the database: the payments and the balance checks (see yourMoney.js).
import { monthOf, nowTime, todayKey } from "../dates";
import { moneyByMonth } from "./yourMoney";

/** The balance checks in one currency, oldest first. */
export async function listChecks(db, currency) {
  return db.getAllAsync(
    `SELECT id, amount_minor, check_date, check_time FROM balance_checks
     WHERE currency = ?
     ORDER BY check_date, check_time, id`,
    [currency]
  );
}

/** Your money in one currency, month by month, up to now: see moneyByMonth. */
export async function yourMoney(db, currency, now = new Date()) {
  const today = todayKey(now);
  // Payments dated after today (added ahead of time) count once their day comes.
  const payments = await db.getAllAsync(
    "SELECT type, amount_minor, payment_date, payment_time FROM payments WHERE currency = ? AND payment_date <= ?",
    [currency, today]
  );
  return moneyByMonth(payments, await listChecks(db, currency), monthOf(today));
}

/**
 * Saves "right now I have this much" (a balance check, dated now). Returns { difference }:
 * how far the app's total was from it (0 for your first one). A positive difference means
 * you have more than the app worked out.
 */
export async function addCheck(db, currency, amountMinor, now = new Date()) {
  const result = await db.runAsync(
    "INSERT INTO balance_checks (currency, amount_minor, check_date, check_time) VALUES (?, ?, ?, ?)",
    [currency, amountMinor, todayKey(now), nowTime(now)]
  );
  const { checks } = await yourMoney(db, currency, now);
  return { difference: checks.find((check) => check.id === result.lastInsertRowId)?.difference ?? 0 };
}

/** Deletes a balance check (one typed by mistake). The totals are worked out again without it. */
export async function deleteCheck(db, id) {
  await db.runAsync("DELETE FROM balance_checks WHERE id = ?", [id]);
}

/** Deletes every balance check. Only the preview's test-data button uses this. */
export async function deleteAllChecks(db) {
  await db.runAsync("DELETE FROM balance_checks");
}
