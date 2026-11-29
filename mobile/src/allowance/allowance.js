// "Safe to spend today": how much you can spend per day for the rest of this month.
// Plain functions with no database, so every rule is quick to test. All amounts are whole
// paise (or cents).
import { monthDays, monthOf } from "../dates";
import { toPaise } from "../money";
import { nextDue } from "../recurring/schedule";

/** Days from `today` to the month's last day, counting today: 29 Nov -> 2, 30 Nov -> 1. */
export function daysLeftInMonth(today) {
  const lastDay = Number(monthDays(monthOf(today)).last.slice(8, 10));
  return lastDay - Number(today.slice(8, 10)) + 1;
}

/**
 * The dates a recurring payment will still charge (or pay) from its next due date up to
 * `until`, inclusive. Nothing for paused or cancelled ones, nothing after an end date.
 */
export function dueDatesUntil(recurring, until) {
  if (recurring.status !== "active") return [];
  const anchorDay = Number(recurring.start_date.slice(8, 10));
  const dates = [];
  let next = recurring.next_due_date;
  while (next <= until && (recurring.end_date === null || next <= recurring.end_date)) {
    dates.push(next);
    next = nextDue(next, recurring.frequency, anchorDay);
  }
  return dates;
}

/**
 * What recurring payments of one type ("expense" or "income") in one currency will still
 * charge or pay in the rest of `today`'s month: { total, items: [{ name, total, dates }] }.
 */
export function stillDueThisMonth(recurringList, today, currency, type) {
  const monthEnd = monthDays(monthOf(today)).last;
  const items = [];
  for (const recurring of recurringList) {
    if (recurring.currency !== currency || recurring.type !== type) continue;
    const dates = dueDatesUntil(recurring, monthEnd);
    if (dates.length > 0) items.push({ name: recurring.name, total: recurring.amount_minor * dates.length, dates });
  }
  return { total: items.reduce((sum, item) => sum + item.total, 0), items };
}

/**
 * The per-day sum.
 *   left     = received + stillComing - spentBeforeToday - stillDue - keepAside
 *   perDay   = left / daysLeft, rounded down (never promises more than there is); 0 if left <= 0
 *   leftToday = perDay - spentToday (negative means over today's amount)
 * Worked out from the start of today, so spending today doesn't change today's amount;
 * tomorrow's amount takes it into account.
 */
export function dailyAllowance({ received, stillComing, spentBeforeToday, stillDue, keepAside, spentToday, daysLeft }) {
  const left = received + stillComing - spentBeforeToday - stillDue - keepAside;
  const perDay = left > 0 ? Math.floor(left / daysLeft) : 0;
  const leftToday = perDay - spentToday;
  return { left, perDay, leftToday };
}

/** What was typed as the keep-aside amount: "3000" -> { amount: 300000 }; "" or "0" -> 0. */
export function parseKeepAside(text) {
  const clean = String(text ?? "").replace(/,/g, "").trim();
  if (clean === "" || /^0+(\.0{1,2})?$/.test(clean)) return { amount: 0 };
  const amount = toPaise(clean);
  if (amount === null) return { error: "Enter an amount like 3000, or 0 to keep nothing aside." };
  return { amount };
}
